"""Load the fictional demo data:  python -m app.seed   (from backend/)

Works on SQLite and PostgreSQL. Creates reference data (fields of study, areas, skills,
certificates), the demo listings with their advert versions and rules, the admin account
(ADMIN_EMAIL / ADMIN_PASSWORD), a demo user (Thandi), and a fictional partner with a recruiter login,
its listings, and a pool of fictional candidates (some of whom applied to the partner's listings). Live listings get a graph outbox event,
so `python -m app.graph_sync` copies them into Neo4j. Safe to run twice.
"""

from __future__ import annotations

import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .config import today as app_today
from .db import SessionLocal, engine, prepare_database
from .engine.matching import NQF
from .models import (
    AdvertVersion,
    Application,
    Area,
    Certificate,
    ConsentRecord,
    Document,
    FieldOfStudy,
    Opportunity,
    Partner,
    Profile,
    RequiredDocument,
    Rule,
    Skill,
    User,
)
from .security import hash_password
from .services import enqueue_graph_event, evaluate_for_user

DEMO_FILE = Path(__file__).resolve().parent.parent / "data" / "demo_data.json"


# Demo dates are written as if today were 14 November 2026. The seed moves them all by the same
# number of days, so on any real day the listings are just as "fresh" (nothing closed by accident).
DEMO_ANCHOR = date(2026, 11, 14)
_shift = timedelta(0)


def _d(value: str | None) -> date | None:
    return date.fromisoformat(value) + _shift if value else None


DOC_WORDS = {"cv": "your CV", "certified_id_copy": "a certified ID copy", "transcript": "your academic transcript",
             "business_plan": "a short business plan", "matric_certificate": "a certified matric certificate"}


def advert_from(o: dict) -> str:
    """Write a plain advert for a fictional demo listing from its rules."""
    parts = [f"{o['organisation']}: {o['title']}."]
    for r in o["rules"]:
        f, v = r["field"], r["value"]
        if f == "field_of_study":
            parts.append(f"Open to people with a qualification in {', '.join(v)}.")
        elif f == "qualification":
            parts.append(f"You need at least a {v}.")
        elif f == "min_average":
            parts.append(f"An average of {v}% or above is required.")
        elif f == "employment":
            parts.append(f"Applicants must currently be {' or '.join(x.replace('_', ' ') for x in v)}.")
        elif f == "location":
            parts.append(f"Only for residents of {', '.join(v)}.")
        elif f == "age_range":
            lo, hi = v
            parts.append(f"Applicants must be aged {lo} to {hi}." if lo and hi else
                         f"Applicants must be {hi} or younger." if hi else f"Applicants must be {lo} or older.")
        elif f == "max_experience_months":
            parts.append(f"No more than {v} months of work experience.")
        elif f == "min_experience_months":
            years = v // 12 if v % 12 == 0 else None
            parts.append(f"At least {years} year{'' if years == 1 else 's'} of work experience." if years
                         else f"At least {v} months of work experience.")
        elif f == "no_previous_graduate_programme":
            parts.append("You may not have been on a graduate programme before.")
        elif f == "skill":
            parts.append(f"Basic {v.replace('_', ' ')} skills are required (a short certificate is enough).")
    docs = [DOC_WORDS.get(d["document_type"], d["document_type"]) for d in o["required_documents"]]
    if docs:
        parts.append(f"Attach {', '.join(docs)}.")
    if o.get("asks_for_fee"):
        parts.append("Successful applicants must pay a R350 admin fee to secure their place.")
    if o.get("closes_on"):
        closes = _d(o["closes_on"])
        parts.append(f"Closing date: {closes.day} {closes.strftime('%B %Y')}.")
    return " ".join(parts)


DEMO_ADMIN = ("admin@demo.matchmade.local", "admin-demo-2026")


def seed(db: Session, with_users: bool = True, today: date | None = None) -> None:
    """Load the demo. Dates are moved so that `today` matches 14 Nov 2026. The default is the API's own
    today (DEMO_TODAY when it is set, else the real date), so what is closed or overdue agrees with the API."""
    global _shift
    _shift = (today or app_today()) - DEMO_ANCHOR
    data = json.loads(DEMO_FILE.read_text(encoding="utf-8"))

    for f in data["fields_of_study"]:  # parents are listed before children
        if db.get(FieldOfStudy, f["code"]) is None:
            db.add(FieldOfStudy(code=f["code"], name=f["name"], parent_code=f["parent"]))
            db.flush()
    for a in data["areas"]:
        if db.get(Area, a["code"]) is None:
            db.add(Area(**a))
    for s in data["skills"]:
        if db.get(Skill, s["code"]) is None:
            db.add(Skill(**s))
    for c in data["certificates"]:
        if db.scalar(select(Certificate).where(Certificate.name == c["name"])) is None:
            db.add(Certificate(name=c["name"], provider=c.get("provider"), cost_zar=c["cost_zar"],
                               is_free=c["cost_zar"] == 0, duration_hours=c.get("duration_hours"),
                               url=c.get("url"), skills=c.get("skills", [])))
    db.flush()

    partner = None
    if "demo_partner" in data:
        org = data["demo_partner"]["organisation"]
        partner = db.scalar(select(Partner).where(Partner.organisation == org))
        if partner is None:
            dp = data["demo_partner"]
            partner = Partner(organisation=org, contact_email=dp.get("contact_email"),
                              registration_number=dp.get("registration_number"), website=dp.get("website"),
                              verified_at=datetime.now(timezone.utc),
                              verification_notes="Demo organisation (fictional): registration checked on CIPC.")
            db.add(partner)
            db.flush()
        elif partner.verified_at is None and not partner.registration_number:
            # A database from before migration 006: the demo organisation was trusted then, so keep it verified.
            dp = data["demo_partner"]
            partner.registration_number, partner.website = dp.get("registration_number"), dp.get("website")
            partner.verified_at = datetime.now(timezone.utc)
            partner.verification_notes = "Demo organisation (fictional): registration checked on CIPC."

    for o in data["opportunities"]:
        if db.scalar(select(Opportunity).where(Opportunity.slug == o["slug"])):
            continue
        opp = Opportunity(
            slug=o["slug"], type=o["type"], title=o["title"], organisation=o["organisation"],
            province=o.get("province"), official_url=o.get("official_url"), closes_on=_d(o.get("closes_on")),
            verified_on=_d(o.get("verified_on")), status=o["status"], asks_for_fee=o.get("asks_for_fee", False),
            starts_on=_d(o.get("starts_on")), ends_on=_d(o.get("ends_on")), mode=o.get("mode"),
            cost_zar=o.get("cost_zar", 0), current_advert_version=1,
            partner_id=partner.id if o.get("partner") and partner else None,
            level=o.get("level"), pay=o.get("pay"), duration=o.get("duration"),
        )
        db.add(opp)
        db.flush()
        version = AdvertVersion(opportunity_id=opp.id, version=1, advert_text=o.get("advert_text") or advert_from(o),
                                verified_on=opp.verified_on)
        version.rules = [Rule(kind=r["field"], operator=r["operator"], value=r["value"],
                              confidence=r.get("confidence", 1.0), reviewed=r.get("confidence", 1.0) >= 0.8)
                         for r in o["rules"]]
        version.required_documents = [RequiredDocument(document_type=d["document_type"],
                                                       max_age_days=d.get("max_age_days"))
                                      for d in o["required_documents"]]
        db.add(version)
        if opp.status == "live":
            enqueue_graph_event(db, opp, "published")

    if with_users:
        s = get_settings()
        if s.admin_password in ("", "change-me-admin"):
            print("No admin created: set ADMIN_PASSWORD in .env, then run `python -m app.seed` again.")
        elif not db.scalar(select(User).where(User.email == s.admin_email)):
            db.add(User(email=s.admin_email, password_hash=hash_password(s.admin_password), role="admin"))
        # Demo reviewer for the hackathon demo (the "Admin review queue" button). Like Thandi's login,
        # this password is public: do not run the demo seed on a production database.
        if not db.scalar(select(User).where(User.email == DEMO_ADMIN[0])):
            db.add(User(email=DEMO_ADMIN[0], password_hash=hash_password(DEMO_ADMIN[1]), role="admin",
                        consent_given_at=datetime.now(timezone.utc)))
        demo = data["demo_youth"]
        if not db.scalar(select(User).where(User.email == demo["email"])):
            now = datetime.now(timezone.utc)
            user = User(email=demo["email"], password_hash=hash_password(demo["password"]), role="youth",
                        consent_given_at=now)
            db.add(user)
            db.flush()
            db.add(ConsentRecord(user_id=user.id, purpose="popia_processing", policy_version=s.privacy_policy_version))
            profile = dict(demo["profile"])
            profile["qualification_level"] = NQF[profile["qualification_level"]]
            db.add(Profile(user_id=user.id, **profile))
            for d in demo["documents"]:
                db.add(Document(user_id=user.id, type=d["type"], certified_on=_d(d.get("certified_on"))))
            _applications(db, user, demo.get("applications", []), s.privacy_policy_version)
        if partner is not None:
            p = data["demo_partner"]
            if not db.scalar(select(User).where(User.email == p["email"])):
                db.add(User(email=p["email"], password_hash=hash_password(p["password"]), role="partner",
                            partner_id=partner.id))
        for c in data.get("demo_candidates", []):
            if db.scalar(select(User).where(User.email == c["email"])):
                continue
            # No password: these fictional people can't sign in. They make the recruiter demo realistic.
            user = User(email=c["email"], role="youth", consent_given_at=datetime.now(timezone.utc))
            db.add(user)
            db.flush()
            db.add(ConsentRecord(user_id=user.id, purpose="popia_processing", policy_version=s.privacy_policy_version))
            profile = dict(c["profile"])
            profile["qualification_level"] = NQF[profile["qualification_level"]]
            db.add(Profile(user_id=user.id, **profile))
            for d in c.get("documents", []):
                db.add(Document(user_id=user.id, type=d["type"], certified_on=_d(d.get("certified_on"))))
            _applications(db, user, c.get("applications", []), s.privacy_policy_version)
    db.commit()


def _applications(db: Session, user: User, apps: list[dict], policy_version: str) -> None:
    """Demo applications: the person agreed to share their profile with the partner, then applied (BR-13)."""
    if not apps:
        return
    db.flush()
    db.refresh(user)  # load the profile and documents just added
    today = DEMO_ANCHOR + _shift
    for a in apps:
        opp = db.scalar(select(Opportunity).where(Opportunity.slug == a["listing"]))
        if opp is None:
            continue
        db.add(ConsentRecord(user_id=user.id, purpose="partner_share", opportunity_id=opp.id,
                             policy_version=policy_version))
        [(_, ev)] = evaluate_for_user(db, user, [opp], today)
        db.add(Application(
            user_id=user.id, opportunity_id=opp.id, advert_version=opp.current_advert_version, status=a["status"],
            applicant_name=user.profile.display_name if user.profile else "Applicant",
            applicant_area=user.profile.area if user.profile else None,
            rules_met=sum(c.status == "pass" for c in ev.checks), rules_total=len(ev.checks),
            readiness_pct=ev.readiness_pct, history=["submitted"] if a["status"] != "submitted" else [],
            applied_on=_d(a["applied_on"]),
        ))


def reset_database() -> None:
    """Delete ALL data and rebuild: for demo rehearsals only."""
    from sqlalchemy import text

    from .db import Base, is_sqlite

    if is_sqlite(str(engine.url)):
        from . import models  # noqa: F401

        Base.metadata.drop_all(engine)
    else:
        with engine.begin() as conn:
            conn.execute(text("DROP SCHEMA IF EXISTS app CASCADE"))
    prepare_database(engine)


if __name__ == "__main__":
    import sys

    if "--reset" in sys.argv:
        if "--yes" not in sys.argv:
            answer = input("This deletes ALL data in the database and reloads the demo. Type yes to continue: ")
            if answer.strip().lower() != "yes":
                raise SystemExit("Cancelled.")
        reset_database()
        print("Database wiped.")
    else:
        prepare_database(engine)
    with SessionLocal() as session:
        seed(session)
    print("Demo data loaded. Demo logins: thandi@demo.matchmade.local / thandi-demo-2026, "
          "admin@demo.matchmade.local / admin-demo-2026, recruiter@demo.matchmade.local / recruiter-demo-2026")
