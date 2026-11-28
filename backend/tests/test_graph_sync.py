"""Graph sync tests with a recording stand-in for Neo4j (no Neo4j server needed)."""

from sqlalchemy import select

from app.graph_sync import CYPHER_DIR, _statements, init_graph, process_outbox
from app.models import GraphSyncOutbox


class FakeTx:
    def __init__(self, log, fail=False):
        self.log, self.fail = log, fail

    def run(self, query, **params):
        if self.fail:
            raise RuntimeError("Neo4j is down")
        self.log.append((" ".join(query.split()), params))


class FakeSession:
    def __init__(self, fail=False):
        self.log, self.fail = [], fail

    def run(self, query, **params):
        FakeTx(self.log, self.fail).run(query, **params)

    def execute_write(self, fn):
        return fn(FakeTx(self.log, self.fail))


def test_thamis_cypher_files_split_into_statements():
    assert len(_statements(CYPHER_DIR / "001_constraints.cypher")) == 14
    seed = _statements(CYPHER_DIR / "002_reference_seed.cypher")
    assert len(seed) == 5 and all(not s.strip().startswith("//") for s in seed)


def test_init_runs_constraints_then_reference_data(session_factory):
    session = FakeSession()
    with session_factory() as db:
        init_graph(session, db)
    queries = [q for q, _ in session.log]
    assert queries[0].startswith("CREATE CONSTRAINT opportunity_id")
    sub = next(p for q, p in session.log if "SUBFIELD_OF" in q)
    assert {"code": "it", "name": "Information Technology", "parent": "ict"} in sub["rows"]
    certs = next(p for q, p in session.log if "TEACHES" in q)["rows"]
    assert any(c["name"] == "SQL for Data Analysis" and c["skills"] == ["sql"] for c in certs)


def test_published_listings_are_mirrored_with_rules_and_concepts(session_factory):
    session = FakeSession()
    with session_factory() as db:
        ok, failed = process_outbox(session, db)
        assert (ok, failed) == (15, 0)  # every live demo listing, 3 of them a partner's
        assert {r.status for r in db.scalars(select(GraphSyncOutbox))} == {"processed"}
    rules = [p for q, p in session.log if q.startswith("MATCH (v:AdvertVersion") and "HAS_RULE" in q]
    every_rule = [r for p in rules for r in p["rules"]]
    northgate_field = next(r for r in every_rule if r["kind"] == "field_of_study" and "ict" in r["fields"])
    assert northgate_field["fields"] == ["ict", "maths"]
    assert any(r["kind"] == "location" and r["provinces"] == ["GP", "MP"] for r in every_rule)
    assert any(r["kind"] == "skill" and r["skill"] == "sql" for r in every_rule)
    # No personal data ever goes to the graph.
    assert not any("thandi" in str(p).lower() or "email" in str(p).lower() for _, p in session.log)


def test_failures_are_recorded_and_retried(session_factory):
    with session_factory() as db:
        ok, failed = process_outbox(FakeSession(fail=True), db)
        assert ok == 0 and failed == 15
        row = db.scalars(select(GraphSyncOutbox)).first()
        assert row.status == "failed" and row.attempt_count == 1 and "Neo4j is down" in row.last_error
        ok, failed = process_outbox(FakeSession(), db)
        assert (ok, failed) == (15, 0)


def test_hiding_a_listing_reaches_the_graph(client, thandi, admin, session_factory):
    from conftest import new_youth

    opp = client.get("/me/matches", headers=thandi).json()["qualify"][0]["opportunity"]
    for h in (thandi, new_youth(client, "a@example.com"), new_youth(client, "b@example.com")):
        client.post(f"/opportunities/{opp['id']}/reports", json={"reason": "fee"}, headers=h)
    session = FakeSession()
    with session_factory() as db:
        process_outbox(session, db)
    status_updates = [p for q, p in session.log if q.startswith("MERGE (o:Opportunity {id: $id}) SET o.status")]
    assert {"id": opp["id"], "status": "hidden"} in status_updates
