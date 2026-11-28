"""Keep the Neo4j knowledge graph in step with PostgreSQL (Thami's design).

PostgreSQL is the system of record. Every listing change writes a row to app.graph_sync_outbox
in the same transaction; this worker reads pending rows and applies them to Neo4j. The graph
never holds personal data: only opportunities, rules and reference data.

    python -m app.graph_sync --init     # constraints + reference data (run once, safe to repeat)
    python -m app.graph_sync            # apply pending outbox events once
    python -m app.graph_sync --watch    # keep applying every few seconds
"""

from __future__ import annotations

import argparse
import json
import time
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .config import get_settings
from .engine.matching import NQF, NQF_TO_NAME
from .models import (
    Area,
    Certificate,
    FieldOfStudy,
    GraphSyncOutbox,
    Opportunity,
    Skill,
)

CYPHER_DIR = Path(__file__).resolve().parents[2] / "database" / "neo4j" / "cypher"
PROVINCES = {
    "Eastern Cape": "EC", "Free State": "FS", "Gauteng": "GP", "KwaZulu-Natal": "KZN", "Limpopo": "LP",
    "Mpumalanga": "MP", "North West": "NW", "Northern Cape": "NC", "Western Cape": "WC",
}
EMPLOYMENT = ["unemployed", "employed", "student", "self_employed"]
DOCUMENT_TYPES = ["cv", "certified_id_copy", "transcript", "certificate", "matric_certificate",
                  "proof_of_address", "business_plan", "other"]
MAX_ATTEMPTS = 5


def connect():
    from neo4j import GraphDatabase

    s = get_settings()
    if not s.neo4j_uri:
        raise SystemExit("NEO4J_URI is empty. Set it in .env (e.g. bolt://localhost:7687) to use the graph.")
    return GraphDatabase.driver(s.neo4j_uri, auth=(s.neo4j_user, s.neo4j_password))


def _statements(path: Path) -> list[str]:
    """Split a .cypher file into statements on ';' at the end of a line; skip // comments."""
    lines = [ln for ln in path.read_text(encoding="utf-8").splitlines() if not ln.strip().startswith("//")]
    parts, current = [], []
    for ln in lines:
        current.append(ln)
        if ln.rstrip().endswith(";"):
            parts.append("\n".join(current).rstrip().rstrip(";"))
            current = []
    if "".join(current).strip():
        parts.append("\n".join(current))
    return [p for p in parts if p.strip()]


def init_graph(session, db: Session) -> int:
    """Thami's constraints and seed, then reference data from PostgreSQL. Returns statements run."""
    count = 0
    for name in ("001_constraints.cypher", "002_reference_seed.cypher"):
        path = CYPHER_DIR / name
        if path.exists():
            for stmt in _statements(path):
                session.run(stmt)
                count += 1

    def write(tx):
        tx.run("UNWIND $rows AS p MERGE (n:Province {code: p.code}) SET n.name = p.name",
               rows=[{"code": c, "name": n} for n, c in PROVINCES.items()])
        tx.run("UNWIND $levels AS l MERGE (q:QualificationLevel {nqf_level: l.nqf}) "
               "SET q.name = coalesce(q.name, 'NQF Level ' + toString(l.nqf)), q.example = l.example",
               levels=[{"nqf": n, "example": NQF_TO_NAME.get(n)} for n in range(1, 11)])
        tx.run("MATCH (a:QualificationLevel), (b:QualificationLevel) WHERE b.nqf_level = a.nqf_level + 1 "
               "MERGE (a)-[:NEXT_LEVEL]->(b)")
        tx.run("UNWIND $codes AS c MERGE (:EmploymentStatus {code: c})", codes=EMPLOYMENT)
        tx.run("UNWIND $codes AS c MERGE (:DocumentType {code: c})", codes=DOCUMENT_TYPES)
        fields = [{"code": f.code, "name": f.name, "parent": f.parent_code} for f in db.scalars(select(FieldOfStudy))]
        tx.run("UNWIND $rows AS f MERGE (n:FieldOfStudy {code: f.code}) SET n.name = f.name", rows=fields)
        tx.run("UNWIND $rows AS f MATCH (c:FieldOfStudy {code: f.code}), (p:FieldOfStudy {code: f.parent}) "
               "MERGE (c)-[:SUBFIELD_OF]->(p)", rows=[f for f in fields if f["parent"]])
        areas = [{"code": a.code, "name": a.name, "province": PROVINCES.get(a.province)} for a in db.scalars(select(Area))]
        tx.run("UNWIND $rows AS a MERGE (n:Area {code: a.code}) SET n.name = a.name "
               "WITH n, a MATCH (p:Province {code: a.province}) MERGE (n)-[:IN_PROVINCE]->(p)", rows=areas)
        tx.run("UNWIND $rows AS s MERGE (n:Skill {code: s.code}) SET n.name = s.name",
               rows=[{"code": s.code, "name": s.name} for s in db.scalars(select(Skill))])
        certs = [{"id": str(c.id), "name": c.name, "provider": c.provider, "is_free": c.is_free,
                  "cost_zar": c.cost_zar, "duration_hours": c.duration_hours, "url": c.url, "skills": c.skills or []}
                 for c in db.scalars(select(Certificate))]
        tx.run("UNWIND $rows AS c MERGE (n:Certificate {id: c.id}) "
               "SET n.name = c.name, n.provider = c.provider, n.is_free = c.is_free, n.cost_zar = c.cost_zar, "
               "n.duration_hours = c.duration_hours, n.url = c.url "
               "WITH n, c UNWIND c.skills AS code MERGE (s:Skill {code: code}) MERGE (n)-[:TEACHES]->(s)", rows=certs)
        tx.run("UNWIND $rows AS c WITH c WHERE c.provider IS NOT NULL "
               "MATCH (n:Certificate {id: c.id}) MERGE (o:Organisation {name: c.provider}) "
               "MERGE (n)-[:OFFERED_BY]->(o)", rows=certs)

    session.execute_write(write)
    return count + 1


def _field_codes(db: Session, names: list[str]) -> list[str]:
    codes = []
    for n in names:
        code = db.scalar(select(FieldOfStudy.code).where(func.lower(FieldOfStudy.name) == n.lower()))
        codes.append(code or n.upper().replace(" ", "_"))
    return codes


def _rule_row(db: Session, r) -> dict:
    v = r.value
    row = {"id": str(r.id), "kind": r.kind, "operator": r.operator, "value_json": json.dumps(v),
           "confidence": float(r.confidence), "reviewed": bool(r.reviewed),
           "fields": [], "nqf": None, "statuses": [], "provinces": [], "skill": None, "certificate": None,
           "min_average": None, "age_min": None, "age_max": None, "max_experience_months": None,
           "min_experience_months": None}
    if r.kind == "field_of_study":
        row["fields"] = _field_codes(db, list(v))
    elif r.kind == "qualification":
        row["nqf"] = v if isinstance(v, int) else NQF.get(v)
    elif r.kind == "employment":
        row["statuses"] = list(v)
    elif r.kind == "location":
        row["provinces"] = [PROVINCES[p] for p in v if p in PROVINCES]
    elif r.kind == "skill":
        row["skill"] = v
    elif r.kind == "certificate":
        row["certificate"] = v
    elif r.kind == "min_average":
        row["min_average"] = v
    elif r.kind == "age_range":
        row["age_min"], row["age_max"] = v[0], v[1]
    elif r.kind == "max_experience_months":
        row["max_experience_months"] = v
    elif r.kind == "min_experience_months":
        row["min_experience_months"] = v
    return row


UPSERT = """
MERGE (o:Opportunity {id: $id})
SET o.type = $type, o.title = $title, o.status = $status, o.official_url = $official_url,
    o.closes_on = CASE WHEN $closes_on IS NULL THEN null ELSE date($closes_on) END,
    o.mode = $mode, o.cost_zar = $cost_zar
MERGE (org:Organisation {name: $organisation})
SET org.org_type = coalesce(org.org_type, 'employer')
MERGE (o)-[:OFFERED_BY]->(org)
MERGE (v:AdvertVersion {opportunity_id: $id, version: $version})
SET v.verified_on = CASE WHEN $verified_on IS NULL THEN null ELSE date($verified_on) END
MERGE (o)-[:HAS_VERSION]->(v)
WITH o, v
OPTIONAL MATCH (o)-[old:CURRENT_VERSION]->()
DELETE old
WITH o, v
MERGE (o)-[:CURRENT_VERSION]->(v)
WITH v
OPTIONAL MATCH (v)-[:HAS_RULE]->(stale:Rule)
DETACH DELETE stale
WITH DISTINCT v
OPTIONAL MATCH (v)-[d:REQUIRES_DOCUMENT]->()
DELETE d
"""

RULES = """
MATCH (v:AdvertVersion {opportunity_id: $id, version: $version})
UNWIND $rules AS r
MERGE (rule:Rule {id: r.id})
SET rule.kind = r.kind, rule.operator = r.operator, rule.value_json = r.value_json,
    rule.confidence = r.confidence, rule.reviewed = r.reviewed, rule.min_average = r.min_average,
    rule.age_min = r.age_min, rule.age_max = r.age_max, rule.max_experience_months = r.max_experience_months,
    rule.min_experience_months = r.min_experience_months
MERGE (v)-[:HAS_RULE]->(rule)
FOREACH (code IN r.fields | MERGE (f:FieldOfStudy {code: code}) MERGE (rule)-[:ON_FIELD]->(f))
FOREACH (n IN CASE WHEN r.nqf IS NULL THEN [] ELSE [r.nqf] END |
    MERGE (q:QualificationLevel {nqf_level: n}) MERGE (rule)-[:MIN_LEVEL]->(q))
FOREACH (code IN r.statuses | MERGE (e:EmploymentStatus {code: code}) MERGE (rule)-[:ACCEPTS_STATUS]->(e))
FOREACH (code IN r.provinces | MERGE (p:Province {code: code}) MERGE (rule)-[:IN_LOCATION]->(p))
FOREACH (code IN CASE WHEN r.skill IS NULL THEN [] ELSE [r.skill] END |
    MERGE (s:Skill {code: code}) MERGE (rule)-[:REQUIRES_SKILL]->(s))
WITH rule, r
OPTIONAL MATCH (c:Certificate) WHERE r.certificate IS NOT NULL AND toLower(c.name) = toLower(r.certificate)
FOREACH (x IN CASE WHEN c IS NULL THEN [] ELSE [1] END | MERGE (rule)-[:REQUIRES_CERTIFICATE]->(c))
"""

DOCS = """
MATCH (v:AdvertVersion {opportunity_id: $id, version: $version})
UNWIND $docs AS d
MERGE (t:DocumentType {code: d.code})
MERGE (v)-[rel:REQUIRES_DOCUMENT]->(t)
SET rel.max_age_days = d.max_age_days
"""

SOURCE = """
MATCH (v:AdvertVersion {opportunity_id: $id, version: $version})
MERGE (s:Source {url: $url})
SET s.name = coalesce(s.name, $name), s.trusted = true
MERGE (v)-[:SOURCED_FROM]->(s)
"""


def apply_event(session, db: Session, event: GraphSyncOutbox) -> None:
    opp = db.get(Opportunity, event.aggregate_id)
    if opp is None:
        return
    oid = str(opp.id)
    if event.event_type in ("opportunity.published", "opportunity.updated"):
        params = {
            "id": oid, "type": opp.type, "title": opp.title, "status": opp.status,
            "official_url": opp.official_url, "closes_on": opp.closes_on.isoformat() if opp.closes_on else None,
            "mode": opp.mode, "cost_zar": opp.cost_zar, "organisation": opp.organisation,
            "version": opp.current_advert_version,
            "verified_on": opp.verified_on.isoformat() if opp.verified_on else None,
        }
        rules = [_rule_row(db, r) for r in opp.rules]
        docs = [{"code": d.document_type, "max_age_days": d.max_age_days} for d in opp.required_documents]

        def write(tx):
            tx.run(UPSERT, **params)
            tx.run(RULES, id=oid, version=opp.current_advert_version, rules=rules)
            tx.run(DOCS, id=oid, version=opp.current_advert_version, docs=docs)
            if opp.official_url:
                tx.run(SOURCE, id=oid, version=opp.current_advert_version, url=opp.official_url,
                       name=opp.organisation)

        session.execute_write(write)
    else:  # hidden, blocked, closed: keep the node, update its status
        session.execute_write(lambda tx: tx.run("MERGE (o:Opportunity {id: $id}) SET o.status = $status",
                                                id=oid, status=opp.status))


def process_outbox(session, db: Session, limit: int = 100) -> tuple[int, int]:
    """Apply pending events in order. Returns (processed, failed)."""
    rows = list(db.scalars(
        select(GraphSyncOutbox)
        .where(or_(GraphSyncOutbox.status == "pending",
                   (GraphSyncOutbox.status == "failed") & (GraphSyncOutbox.attempt_count < MAX_ATTEMPTS)))
        .order_by(GraphSyncOutbox.created_at).limit(limit)))
    ok = failed = 0
    for row in rows:
        row.status, row.attempt_count = "processing", row.attempt_count + 1
        db.commit()
        try:
            apply_event(session, db, row)
            row.status, row.processed_at, row.last_error = "processed", datetime.now(timezone.utc), None
            ok += 1
        except Exception as exc:  # noqa: BLE001  (record any failure and retry later)
            row.status, row.last_error = "failed", str(exc)[:1000]
            failed += 1
        db.commit()
    return ok, failed


def main() -> None:
    from .db import SessionLocal

    parser = argparse.ArgumentParser(description="Sync PostgreSQL to the Neo4j knowledge graph.")
    parser.add_argument("--init", action="store_true", help="create constraints and reference data first")
    parser.add_argument("--watch", action="store_true", help="keep running and sync every few seconds")
    args = parser.parse_args()

    # The API applies the migrations; this worker only reads and syncs.
    driver = connect()
    with driver, driver.session() as session, SessionLocal() as db:
        if args.init:
            print(f"Graph set up ({init_graph(session, db)} steps).")
        while True:
            ok, failed = process_outbox(session, db)
            if ok or failed or not args.watch:
                print(f"Graph sync: {ok} applied, {failed} failed.")
            if not args.watch:
                break
            time.sleep(5)


if __name__ == "__main__":
    main()
