"""Glue between database rows and the engine."""

from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from .config import get_settings
from .engine.matching import (
    DocRequirement,
    DocumentData,
    Evaluation,
    OpportunityData,
    ProfileData,
    RuleData,
    evaluate,
)
from .models import Document, MatchResult, Opportunity, Profile, Report, User
from .schemas import DocCheckOut, MatchOut, OpportunitySummary, RuleCheckOut


def profile_data(profile: Profile | None) -> ProfileData:
    if profile is None:
        return ProfileData()
    return ProfileData(
        qualification_level=profile.qualification_level,
        field_of_study=profile.field_of_study,
        average_pct=profile.average_pct,
        province=profile.province,
        birth_year=profile.birth_year,
        employment_status=profile.employment_status,
        experience_months=profile.experience_months,
        been_on_graduate_programme=profile.been_on_graduate_programme,
        certificates=tuple(profile.certificates or ()),
    )


def opportunity_data(o: Opportunity) -> OpportunityData:
    return OpportunityData(
        id=o.id,
        rules=tuple(RuleData(r.field, r.operator, r.value, r.id) for r in o.rules),
        required_documents=tuple(DocRequirement(d.document_type, d.max_age_days) for d in o.required_documents),
    )


def document_data(docs: list[Document]) -> list[DocumentData]:
    return [DocumentData(d.type, d.certified_on) for d in docs]


def visible_opportunities(db: Session, today: date) -> list[Opportunity]:
    """Only live listings that haven't closed (BR-08, BR-09, BR-12)."""
    stmt = (
        select(Opportunity)
        .where(Opportunity.status == "live", Opportunity.closes_on >= today, Opportunity.asks_for_fee.is_(False))
        .options(selectinload(Opportunity.rules), selectinload(Opportunity.required_documents))
        .order_by(Opportunity.closes_on)
    )
    return list(db.scalars(stmt))


def to_match_out(o: Opportunity, ev: Evaluation, today: date, saved: bool = False) -> MatchOut:
    return MatchOut(
        opportunity=OpportunitySummary.model_validate(o),
        result=ev.result,
        reasons=[RuleCheckOut(field=c.field, status=c.status, reason=c.reason) for c in ev.checks],
        missing_profile_fields=ev.missing_fields,
        documents=[DocCheckOut(document_type=d.document_type, ready=d.ready, reason=d.reason) for d in ev.documents],
        readiness_pct=ev.readiness_pct,
        days_left=(o.closes_on - today).days,
        saved=saved,
    )


def evaluate_for_user(user: User, opps: list[Opportunity], today: date) -> list[tuple[Opportunity, Evaluation]]:
    p = profile_data(user.profile)
    docs = document_data(user.documents)
    days = get_settings().certified_copy_default_days
    return [(o, evaluate(opportunity_data(o), p, docs, today, days)) for o in opps]


def store_matches(db: Session, user: User, results: list[tuple[Opportunity, Evaluation]]) -> None:
    """Keep a snapshot of each result with the advert version it used (NFR-11)."""
    existing = {m.opportunity_id: m for m in db.scalars(select(MatchResult).where(MatchResult.user_id == user.id))}
    for o, ev in results:
        row = existing.get(o.id) or MatchResult(user_id=user.id, opportunity_id=o.id)
        row.result, row.rules_met, row.rules_failed = ev.result, ev.rules_met, ev.rules_failed
        row.readiness_pct, row.advert_version = ev.readiness_pct, o.advert_version
        db.add(row)
    db.commit()


def report_count(db: Session, opportunity_id: int) -> int:
    return db.scalar(select(func.count()).select_from(Report).where(Report.opportunity_id == opportunity_id)) or 0


def reminder_dates(closes_on: date, today: date) -> list[date]:
    """7, 3 and 1 days before the closing date, skipping dates already past (BR-11)."""
    dates = [closes_on - timedelta(days=d) for d in get_settings().reminder_day_list]
    return [d for d in dates if d >= today]
