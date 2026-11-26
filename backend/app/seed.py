"""Load the fictional demo data:  python -m app.seed   (from backend/)

Creates tables, the admin account from ADMIN_EMAIL / ADMIN_PASSWORD, the demo listings,
the Unlock graph and a demo user (Thandi). Safe to run twice: existing rows are skipped.
"""

from __future__ import annotations

import json
from datetime import date, datetime, timezone
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .db import Base, SessionLocal, engine
from .models import Document, Edge, Node, Opportunity, Profile, RequiredDocument, Rule, User
from .security import hash_password

DEMO_FILE = Path(__file__).resolve().parent.parent / "data" / "demo_data.json"


def _node(db: Session, type_: str, name: str, **extra) -> Node:
    node = db.scalar(select(Node).where(Node.name == name))
    if node is None:
        node = Node(type=type_, name=name, **extra)
        db.add(node)
        db.flush()
    return node


def seed(db: Session, with_users: bool = True) -> None:
    data = json.loads(DEMO_FILE.read_text(encoding="utf-8"))

    for c in data["certificates"]:
        _node(db, "certificate", c["name"], cost_zar=c["cost_zar"], duration_weeks=c["duration_weeks"],
              url=c.get("url"))

    for o in data["opportunities"]:
        if db.scalar(select(Opportunity).where(Opportunity.slug == o["slug"])):
            continue
        opp = Opportunity(
            slug=o["slug"], type=o["type"], title=o["title"], organisation=o["organisation"],
            province=o.get("province"), official_url=o.get("official_url"),
            closes_on=date.fromisoformat(o["closes_on"]),
            verified_on=date.fromisoformat(o["verified_on"]) if o.get("verified_on") else None,
            status=o["status"], asks_for_fee=o.get("asks_for_fee", False),
            starts_on=date.fromisoformat(o["starts_on"]) if o.get("starts_on") else None,
            ends_on=date.fromisoformat(o["ends_on"]) if o.get("ends_on") else None,
            mode=o.get("mode"), cost_zar=o.get("cost_zar", 0),
        )
        opp.rules = [Rule(field=r["field"], operator=r["operator"], value=r["value"],
                          confidence=r.get("confidence", 1.0)) for r in o["rules"]]
        opp.required_documents = [RequiredDocument(document_type=d["document_type"],
                                                   max_age_days=d.get("max_age_days")) for d in o["required_documents"]]
        db.add(opp)
        db.flush()
        # Graph: certificate --opens--> opportunity (the graph proposes Unlock candidates).
        opp_node = _node(db, "opportunity", f"opportunity:{opp.slug}")
        for r in o["rules"]:
            if r["field"] == "certificate":
                cert = _node(db, "certificate", r["value"])
                db.add(Edge(from_id=cert.id, to_id=opp_node.id, type="opens"))

    if with_users:
        s = get_settings()
        if not db.scalar(select(User).where(User.email == s.admin_email)):
            db.add(User(email=s.admin_email, password_hash=hash_password(s.admin_password), role="admin"))
        demo = data["demo_youth"]
        if not db.scalar(select(User).where(User.email == demo["email"])):
            user = User(email=demo["email"], password_hash=hash_password(demo["password"]), role="youth",
                        consent_given_at=datetime.now(timezone.utc))
            db.add(user)
            db.flush()
            db.add(Profile(user_id=user.id, **demo["profile"]))
            for d in demo["documents"]:
                db.add(Document(user_id=user.id, type=d["type"],
                                certified_on=date.fromisoformat(d["certified_on"]) if d.get("certified_on") else None))
    db.commit()


if __name__ == "__main__":
    Base.metadata.create_all(engine)
    with SessionLocal() as session:
        seed(session)
    print("Demo data loaded. Sign in at /docs as thandi@demo.matchmade.local / thandi-demo-2026")
