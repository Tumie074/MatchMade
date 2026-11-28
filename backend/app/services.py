"""Glue between database rows and the engine."""

from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from .config import get_settings
from .engine.matching import (
    NQF_TO_NAME,
    RULE_KIND,
    DocRequirement,
    DocumentData,
    Evaluation,
    OpportunityData,
    ProfileData,
    RuleData,
    evaluate,
)
from .models import (
    AdvertVersion,
    Application,
    Area,
    Certificate,
    Document,
    FieldOfStudy,
    GraphSyncOutbox,
    MatchResult,
    Opportunity,
    Profile,
    Report,
    User,
)
from .schemas import (
    ApplicantOut,
    DocCheckOut,
    FeedbackStatsOut,
    MatchOut,
    MatchSnapshotOut,
    MyApplicationOut,
    OpportunitySummary,
    PartnerApplicationOut,
    PoolOut,
    RuleCheckOut,
)


# ---------- Reference data lookups (mirrors of the Neo4j graph) ----------

def field_ancestors(db: Session, field_name: str | None) -> tuple[str, ...]:
    """IT -> (ICT, STEM): walk SUBFIELD_OF up the tree."""
    if not field_name:
        return ()
    node = db.scalar(select(FieldOfStudy).where(func.lower(FieldOfStudy.name) == field_name.strip().lower()))
    names: list[str] = []
    seen: set[str] = set()
    while node is not None and node.parent_code and node.parent_code not in seen:
        seen.add(node.parent_code)
        node = db.get(FieldOfStudy, node.parent_code)
        if node is not None:
            names.append(node.name)
    return tuple(names)


def province_for(db: Session, profile: Profile) -> str | None:
    """Use the profile's province, or work it out from the area (Area IN_PROVINCE Province)."""
    if profile.province:
        return profile.province
    if profile.area:
        area = db.scalar(select(Area).where(func.lower(Area.name) == profile.area.strip().lower()))
        return area.province if area else None
    return None


def skills_for(db: Session, certificate_names: list[str]) -> tuple[str, ...]:
    """Skills taught by the certificates a user holds (Certificate TEACHES Skill)."""
    if not certificate_names:
        return ()
    lowered = [c.lower() for c in certificate_names]
    certs = db.scalars(select(Certificate).where(func.lower(Certificate.name).in_(lowered)))
    return tuple(sorted({s for c in certs for s in (c.skills or [])}))


# ---------- Rows to engine data ----------

def profile_data(db: Session, profile: Profile | None) -> ProfileData:
    if profile is None:
        return ProfileData()
    certs = list(profile.certificates or [])
    skills = sorted(set(profile.skills or []) | set(skills_for(db, certs)))
    return ProfileData(
        qualification_level=NQF_TO_NAME.get(profile.qualification_level) if profile.qualification_level else None,
        field_of_study=profile.field_of_study,
        average_pct=profile.average_pct,
        province=province_for(db, profile),
        birth_year=profile.birth_year,
        employment_status=profile.employment_status,
        experience_months=profile.experience_months,
        been_on_graduate_programme=profile.been_on_graduate_programme,
        certificates=tuple(certs),
        skills=tuple(skills),
        area=profile.area,
        field_ancestors=field_ancestors(db, profile.field_of_study),
    )


def opportunity_data(o: Opportunity) -> OpportunityData:
    return OpportunityData(
        id=o.id,
        rules=tuple(RuleData(r.kind, r.operator, r.value, r.id) for r in o.rules),
        required_documents=tuple(DocRequirement(d.document_type, d.max_age_days) for d in o.required_documents),
    )


def document_data(docs: list[Document]) -> list[DocumentData]:
    return [DocumentData(d.type, d.certified_on) for d in docs]


def visible_opportunities(db: Session, today: date) -> list[Opportunity]:
    """Only live listings that haven't closed and don't ask for money (BR-08, BR-09, BR-12)."""
    stmt = (
        select(Opportunity)
        .where(Opportunity.status == "live", Opportunity.asks_for_fee.is_(False),
               or_(Opportunity.closes_on.is_(None), Opportunity.closes_on >= today))
        .options(selectinload(Opportunity.current).selectinload(AdvertVersion.rules),
                 selectinload(Opportunity.current).selectinload(AdvertVersion.required_documents))
        .order_by(Opportunity.closes_on.is_(None), Opportunity.closes_on)
    )
    return list(db.scalars(stmt))


def is_visible(o: Opportunity | None, today: date) -> bool:
    return (o is not None and o.status == "live" and not o.asks_for_fee
            and (o.closes_on is None or o.closes_on >= today))


def days_left(o: Opportunity, today: date) -> int | None:
    return (o.closes_on - today).days if o.closes_on else None


def to_match_out(o: Opportunity, ev: Evaluation, today: date, saved: bool = False) -> MatchOut:
    return MatchOut(
        opportunity=OpportunitySummary.model_validate(o),
        result=ev.result,
        reasons=[RuleCheckOut(field=c.field, kind=RULE_KIND.get(c.field, c.field), status=c.status, reason=c.reason,
                              rule_id=c.rule_id, label=c.label, badge=c.badge, user_value=c.user_value,
                              evidence=c.evidence) for c in ev.checks],
        missing_profile_fields=ev.missing_fields,
        documents=[DocCheckOut(document_type=d.document_type, ready=d.ready, reason=d.reason, status=d.status,
                               max_age_days=d.max_age_days, days_left=d.days_left) for d in ev.documents],
        readiness_pct=ev.readiness_pct,
        days_left=days_left(o, today),
        saved=saved,
    )


def evaluate_for_user(db: Session, user: User, opps: list[Opportunity],
                      today: date) -> list[tuple[Opportunity, Evaluation]]:
    p = profile_data(db, user.profile)
    docs = document_data(user.documents)
    days = get_settings().certified_copy_default_days
    return [(o, evaluate(opportunity_data(o), p, docs, today, days)) for o in opps]


def store_matches(db: Session, user: User, results: list[tuple[Opportunity, Evaluation]]) -> None:
    """Keep one snapshot per user per advert version (NFR-11)."""
    existing = {(m.opportunity_id, m.advert_version): m
                for m in db.scalars(select(MatchResult).where(MatchResult.user_id == user.id))}
    for o, ev in results:
        key = (o.id, o.current_advert_version)
        row = existing.get(key) or MatchResult(user_id=user.id, opportunity_id=o.id,
                                               advert_version=o.current_advert_version)
        row.result, row.rules_met, row.rules_failed = ev.result, ev.rules_met, ev.rules_failed
        row.readiness_pct = ev.readiness_pct
        db.add(row)
    db.commit()


def report_count(db: Session, opportunity_id) -> int:
    return db.scalar(select(func.count()).select_from(Report).where(Report.opportunity_id == opportunity_id)) or 0


def reminder_dates(closes_on: date | None, today: date) -> list[tuple[int, date]]:
    """(offset, date) for 7, 3 and 1 days before closing, skipping dates already past (BR-11)."""
    if closes_on is None:
        return []
    pairs = [(d, closes_on - timedelta(days=d)) for d in get_settings().reminder_day_list]
    return [(d, when) for d, when in pairs if when >= today]


def enqueue_graph_event(db: Session, opp: Opportunity, event: str) -> None:
    """Outbox row in the SAME transaction as the listing change; the graph sync applies it to Neo4j."""
    db.add(GraphSyncOutbox(aggregate_id=opp.id, event_type=f"opportunity.{event}",
                           payload={"status": opp.status, "version": opp.current_advert_version}))


# ---------- Applications and the partner portal (004) ----------

def feedback_due_on(o: Opportunity) -> date | None:
    """Partners reply to every applicant within FEEDBACK_DUE_DAYS of the closing date."""
    if o.partner_id is None or o.closes_on is None:
        return None
    return o.closes_on + timedelta(days=get_settings().feedback_due_days)


def is_overdue(a: Application, o: Opportunity, today: date) -> bool:
    due = feedback_due_on(o)
    return a.feedback is None and due is not None and due < today


def _application_fields(a: Application, today: date) -> dict:
    o = a.opportunity
    return dict(id=a.id, opportunity_id=a.opportunity_id, status=a.status, applied_on=a.applied_on,
                history=list(a.history or []), interview=a.interview, feedback=a.feedback,
                feedback_due_on=feedback_due_on(o), overdue=is_overdue(a, o, today))


def my_application_out(a: Application, today: date) -> MyApplicationOut:
    o = a.opportunity
    return MyApplicationOut(**_application_fields(a, today), title=o.title, org=o.organisation,
                            partner=o.partner_id is not None, closes_on=o.closes_on)


def partner_application_out(a: Application, today: date, has_video: bool = False,
                            has_photo: bool = False) -> PartnerApplicationOut:
    return PartnerApplicationOut(
        **_application_fields(a, today),
        applicant=ApplicantOut(name=a.applicant_name, area=a.applicant_area, has_video=has_video, has_photo=has_photo),
        match=MatchSnapshotOut(met=a.rules_met, total=a.rules_total, readiness=a.readiness_pct),
    )


def feedback_stats(db: Session, partner_id, today: date) -> FeedbackStatsOut:
    """How well a partner keeps the feedback promise: shown to young people on its listings."""
    apps = list(db.scalars(select(Application).join(Opportunity)
                           .where(Opportunity.partner_id == partner_id)
                           .options(selectinload(Application.opportunity))))
    return FeedbackStatsOut(given=sum(a.feedback is not None for a in apps), total=len(apps),
                            overdue=sum(is_overdue(a, a.opportunity, today) for a in apps),
                            due_days=get_settings().feedback_due_days)


def level_of_months(months: int | None) -> str:
    years = (months or 0) / 12
    return "intermediate" if years >= 3 else "junior" if years >= 1 else "graduate"


def candidate_pool(db: Session) -> list[ProfileData]:
    """Every young person who consented and has a profile. Partners only ever see counts of them."""
    users = db.scalars(select(User)
                       .where(User.role.in_(("youth", "founder")), User.consent_given_at.is_not(None),
                              User.deleted_at.is_(None))
                       .options(selectinload(User.profile)))
    return [profile_data(db, u.profile) for u in users if u.profile is not None]


def pool_stats(pool: list[ProfileData], rules: list[RuleData], today: date) -> PoolOut:
    """How many candidates already qualify for these rules, and how many miss just one."""
    opp = OpportunityData(id=None, rules=tuple(rules))
    by_level = {"graduate": 0, "junior": 0, "intermediate": 0}
    qualified = one_away = 0
    for p in pool:
        ev = evaluate(opp, p, [], today)
        if ev.result == "yes":
            qualified += 1
            by_level[level_of_months(p.experience_months)] += 1
        elif sum(c.status == "fail" for c in ev.checks) == 1:
            one_away += 1
    return PoolOut(qualified=qualified, one_away=one_away, by_level=by_level, pool_size=len(pool))


def organisation_out(db: Session, p) -> "OrganisationOut":
    from urllib.parse import urlparse

    from .models import Opportunity as _Opp
    from .schemas import OrganisationOut
    site = (urlparse(p.website).hostname or "").removeprefix("www.") if p.website else ""
    mail = (p.contact_email or "").rpartition("@")[2].lower()
    pending = db.scalar(select(func.count()).select_from(_Opp).where(_Opp.partner_id == p.id, _Opp.status == "pending"))
    return OrganisationOut(id=p.id, organisation=p.organisation, contact_email=p.contact_email,
                           registration_number=p.registration_number, website=p.website, verified_at=p.verified_at,
                           verification_notes=p.verification_notes,
                           email_matches_website=bool(site and mail and (mail == site or mail.endswith("." + site))),
                           pending_listings=pending or 0)


def trust_checks(db: Session, o) -> list[str]:
    """Plain-language list of what was checked before this listing reached young people."""
    from .models import ListingDecision, Partner
    out: list[str] = []
    partner = db.get(Partner, o.partner_id) if o.partner_id else None
    if partner and partner.verified_at:
        out.append(f"Organisation verified by Match Made: company registration {partner.registration_number} "
                   f"checked on {partner.verified_at:%d %b %Y}.")
    reviewed = db.scalar(select(ListingDecision.id).where(ListingDecision.opportunity_id == o.id,
                                                          ListingDecision.decision == "publish",
                                                          ListingDecision.admin_id.is_not(None)))
    if reviewed:
        out.append("Approved by a Match Made reviewer before it went live.")
    if o.verified_on:
        out.append(("Posted directly by the organisation" if partner else "Closing date checked on the official source")
                   + f" on {o.verified_on:%d %b %Y}.")
    out.append("Scanned for application fees: none asked. Real opportunities never charge you to apply.")
    out.append("Anyone can report it: 3 reports hide it until a person checks it again.")
    return out
