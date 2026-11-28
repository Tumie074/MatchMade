"""Admin: the AI advert reader, the review queue and publish/block decisions (FR-18, FR-21)."""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session, selectinload

from ..config import get_settings, today
from ..db import get_db
from ..extraction import LLM, ExtractionError, extract, get_llm
from ..models import (
    AdvertExtraction,
    AdvertVersion,
    ListingDecision,
    Opportunity,
    Partner,
    Report,
    RequiredDocument,
    Rule,
    User,
)
from ..schemas import (
    DecisionIn, ExtractIn, ExtractOut, OpportunitySummary, OrganisationIn, OrganisationOut, ReviewItem, RuleOut,
)
from ..security import admin_user
from ..services import enqueue_graph_event, organisation_out, report_count

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/review-queue", response_model=list[ReviewItem])
def review_queue(_: User = Depends(admin_user), db: Session = Depends(get_db)) -> list[ReviewItem]:
    """Listings waiting for review, hidden by reports, or with low-confidence or unreviewed rules."""
    threshold = get_settings().extraction_confidence_threshold
    opps = db.scalars(select(Opportunity)
                      .options(selectinload(Opportunity.current).selectinload(AdvertVersion.rules))
                      .order_by(Opportunity.closes_on))
    queue: list[ReviewItem] = []
    for o in opps:
        if o.status in ("blocked", "closed") and not (o.asks_for_fee and o.status == "blocked" and
                                                       report_count(db, o.id) == 0 and o.verified_on is None
                                                       and _undecided(db, o)):
            continue
        low = [r for r in o.rules if r.confidence < threshold and not r.reviewed]
        reports = report_count(db, o.id)
        if o.status == "live" and not low and not reports:
            continue
        reasons: list[str] = []
        if o.status == "pending":
            reasons.append("Waiting for review.")
            if o.partner_id and (p := db.get(Partner, o.partner_id)) and p.verified_at is None:
                reasons.append(f"Posted by {p.organisation}, which isn't verified yet: verify the organisation first.")
        if o.status == "hidden":
            reasons.append("Hidden after user reports (BR-10).")
        if low:
            reasons.append(f"{len(low)} rule(s) extracted with low confidence (BR-04).")
        if o.verified_on is None:
            reasons.append("Closing date not yet checked on the official source (BR-09).")
        if o.asks_for_fee:
            reasons.append("Asks applicants for money (BR-08).")
        if reports:
            reasons.append(f"Reported by {reports} user(s).")
        flags = []
        if o.asks_for_fee:
            flags.append("Asks applicants to pay money (BR-08): real employers never charge to apply.")
        queue.append(ReviewItem(
            opportunity=OpportunitySummary.model_validate(o), status=o.status, reasons=reasons,
            report_count=reports, low_confidence_rules=[RuleOut.model_validate(r) for r in low],
            rules=[RuleOut.model_validate(r) for r in o.rules], scam_flags=flags,
            advert_text=o.current.advert_text if o.current else None, received=o.created_at,
        ))
    return queue


def _undecided(db: Session, o: Opportunity) -> bool:
    """A fee-asking advert blocked automatically stays in the queue until a person confirms it."""
    return db.scalar(select(ListingDecision.id).where(ListingDecision.opportunity_id == o.id,
                                                      ListingDecision.admin_id.is_not(None))) is None


@router.get("/decisions")
def list_decisions(_: User = Depends(admin_user), db: Session = Depends(get_db)) -> list[dict]:
    """The audit trail of listing decisions, newest first."""
    rows = db.scalars(select(ListingDecision).order_by(ListingDecision.created_at.desc()).limit(200))
    return [{"id": str(d.id), "opportunity_id": str(d.opportunity_id), "decision": d.decision, "note": d.reason,
             "by_admin": d.admin_id is not None, "at": d.created_at.isoformat()} for d in rows]


@router.post("/listings/{opp_id}/decision", response_model=OpportunitySummary)
def decide(opp_id: uuid.UUID, body: DecisionIn, admin: User = Depends(admin_user),
           db: Session = Depends(get_db)) -> Opportunity:
    """Publish or block a listing. Written to the audit trail and the graph outbox in one transaction."""
    opp = db.get(Opportunity, opp_id)
    if opp is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Listing not found.")
    if body.closes_on:
        opp.closes_on = body.closes_on
    if body.verified_on:
        opp.verified_on = body.verified_on
        if opp.current:
            opp.current.verified_on = body.verified_on
    if body.action in ("hide", "edit"):
        # hide: keep it out of matches; edit: leave it pending while the rules are corrected.
        if body.action == "hide" and opp.status == "live":
            opp.status = "hidden"
            enqueue_graph_event(db, opp, "hidden")
        db.add(ListingDecision(opportunity_id=opp.id, admin_id=admin.id, decision=body.action, reason=body.note))
        db.commit()
        return opp
    if body.action == "publish":
        if opp.asks_for_fee:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY,
                                "Listings that ask applicants for money can't be published (BR-08).")
        if opp.verified_on is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY,
                                "Check the closing date on the official source first (BR-09).")
        now = datetime.now(timezone.utc)
        db.execute(update(Rule).where(Rule.opportunity_id == opp.id,
                                      Rule.advert_version == opp.current_advert_version).values(reviewed=True))
        db.execute(update(AdvertExtraction)
                   .where(AdvertExtraction.opportunity_id == opp.id,
                          AdvertExtraction.advert_version == opp.current_advert_version,
                          AdvertExtraction.review_status == "draft")
                   .values(review_status="approved", reviewed_by=admin.id, reviewed_at=now))
        db.execute(update(Report).where(Report.opportunity_id == opp.id, Report.status == "open")
                   .values(status="reviewed"))
        opp.status = "live"
        enqueue_graph_event(db, opp, "published")
    else:
        opp.status = "blocked"
        enqueue_graph_event(db, opp, "blocked")
    db.add(ListingDecision(opportunity_id=opp.id, admin_id=admin.id, decision=body.action, reason=body.note))
    db.commit()
    return opp


@router.post("/extract", response_model=ExtractOut, status_code=status.HTTP_201_CREATED)
def extract_advert(body: ExtractIn, admin: User = Depends(admin_user), db: Session = Depends(get_db),
                   llm: LLM = Depends(get_llm)) -> ExtractOut:
    """Paste an advert: the local AI turns it into rules and saves a PENDING listing for review.

    Nothing goes live until an admin publishes it with a verified closing date.
    """
    try:
        ex, rules, warnings = extract(body.advert_text, llm)
    except ExtractionError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc)) from exc

    slug = re.sub(r"[^a-z0-9]+", "-", f"{ex.organisation} {ex.title}".lower()).strip("-")[:60]
    now = datetime.now(timezone.utc)
    opp = Opportunity(
        id=uuid.uuid4(), slug=f"{slug}-{uuid.uuid4().hex[:6]}", type=ex.type, title=ex.title,
        organisation=ex.organisation, province=ex.provinces[0] if len(ex.provinces) == 1 else None,
        official_url=body.official_url or ex.official_url, closes_on=ex.closes_on or today(),
        status="blocked" if ex.asks_for_fee else "pending", asks_for_fee=ex.asks_for_fee,
        current_advert_version=1,
    )
    db.add(opp)
    db.flush()  # insert order matters: opportunity, then its version, then what points at the version
    version = AdvertVersion(opportunity_id=opp.id, version=1, advert_text=body.advert_text, extracted_at=now)
    version.rules = [Rule(kind=r["field"], operator=r["operator"], value=r["value"], confidence=r["confidence"])
                     for r in rules]
    version.required_documents = [RequiredDocument(document_type=d) for d in ex.documents]
    db.add(version)
    db.flush()
    db.add(AdvertExtraction(opportunity_id=opp.id, advert_version=1, rules={"rules": rules, "warnings": warnings},
                            confidence=ex.confidence, review_status="draft", extracted_at=now))
    if ex.asks_for_fee:
        db.add(ListingDecision(opportunity_id=opp.id, admin_id=None, decision="block",
                               reason="Blocked automatically: the advert asks applicants for money (BR-08)."))
    db.commit()
    return ExtractOut(
        opportunity=OpportunitySummary.model_validate(opp), status=opp.status, asks_for_fee=opp.asks_for_fee,
        rules=rules, required_documents=list(ex.documents), warnings=warnings,
    )


# ---------- Organisation verification: a partner's listings go live without review only once verified ----------

@router.get("/organisations", response_model=list[OrganisationOut])
def organisations(_: User = Depends(admin_user), db: Session = Depends(get_db)) -> list[OrganisationOut]:
    """Every partner organisation, unverified first."""
    partners = db.scalars(select(Partner).order_by(Partner.verified_at.is_not(None), Partner.organisation))
    return [organisation_out(db, p) for p in partners]


@router.post("/organisations/{partner_id}/verify", response_model=OrganisationOut)
def verify_organisation(partner_id: uuid.UUID, body: OrganisationIn, admin: User = Depends(admin_user),
                        db: Session = Depends(get_db)) -> OrganisationOut:
    """Mark an organisation verified after checking, by hand: the CIPC registration number on the CIPC
    BizPortal (the company exists and is active), that the website belongs to it, and that the contact
    email uses the same domain or was confirmed by phone. The checks are recorded in the notes."""
    p = db.get(Partner, partner_id)
    if p is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Organisation not found.")
    p.registration_number, p.website = body.registration_number, body.website
    p.verified_at, p.verified_by = datetime.now(timezone.utc), admin.id
    p.verification_notes = (body.notes or "").strip() or "Registration checked on CIPC; website and contact confirmed."
    db.commit()
    return organisation_out(db, p)


@router.post("/organisations/{partner_id}/unverify", response_model=OrganisationOut)
def unverify_organisation(partner_id: uuid.UUID, admin: User = Depends(admin_user),
                          db: Session = Depends(get_db)) -> OrganisationOut:
    """Withdraw verification (e.g. after scam reports). New listings go back to waiting for review."""
    p = db.get(Partner, partner_id)
    if p is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Organisation not found.")
    p.verified_at, p.verified_by = None, None
    p.verification_notes = f"Verification withdrawn by admin {admin.id}."
    db.commit()
    return organisation_out(db, p)
