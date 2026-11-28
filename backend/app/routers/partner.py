"""Recruiter (partner) portal: post roles, see pre-screened applicants, and give every one of them feedback.

Partners see anonymous counts of who qualifies. They see a person's name, area and match only after that
person applies and agrees to share their profile with this partner (BR-13). Feedback is required to close
an application, and is due FEEDBACK_DUE_DAYS after the listing closes. While any feedback is overdue,
the partner can't post a new listing.
"""

from __future__ import annotations

import re
import uuid
from collections import defaultdict
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from ..config import get_settings, today
from ..db import get_db
from ..engine.matching import NQF_TO_NAME, QUALIFICATION_LEVELS, RuleData
from ..extraction import detect_fee
from ..models import (
    AdvertVersion,
    Application,
    Certificate,
    ConsentRecord,
    FieldOfStudy,
    IntroVideo,
    ProfilePhoto,
    ListingDecision,
    Opportunity,
    Partner,
    RequiredDocument,
    Rule,
    Skill,
    User,
)
from ..schemas import (
    PROVINCES,
    CourseOut,
    ListingCreatedOut,
    ListingIn,
    OrganisationIn,
    OrganisationOut,
    PartnerApplicationOut,
    PartnerListingOut,
    PartnerOverviewOut,
    PartnerStatsOut,
    PoolOut,
    PreviewIn,
    RuleIn,
    RuleOut,
    StatusIn,
)
from .. import media
from ..security import partner_user
from ..seed import advert_from
from ..services import (
    candidate_pool,
    enqueue_graph_event,
    feedback_due_on,
    is_overdue,
    organisation_out,
    partner_application_out,
    pool_stats,
)

router = APIRouter(prefix="/partner", tags=["partner"])

EMPLOYMENT = {"unemployed", "employed", "student", "self_employed"}
MEETING_LINK = {
    "teams": re.compile(r"^https://teams\.(microsoft|live)\.com/", re.I),
    "meet": re.compile(r"^https://meet\.google\.com/", re.I),
}
MEETING_NAME = {"teams": "Microsoft Teams", "meet": "Google Meet"}
MIN_FEEDBACK = 40


def current_partner(user: User = Depends(partner_user), db: Session = Depends(get_db)) -> tuple[User, Partner]:
    partner = db.get(Partner, user.partner_id) if user.partner_id else None
    if partner is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This account isn't linked to a partner organisation yet.")
    return user, partner


def _bad(msg: str) -> HTTPException:
    return HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, msg)


# ---------- Rules a partner may set ----------

OPERATOR = {
    "field_of_study": "in", "qualification": "gte", "min_average": "gte", "employment": "in", "location": "in",
    "age_range": "between", "min_experience_months": "gte", "max_experience_months": "lte", "skill": "has",
    "certificate": "has",
}


def _str_list(v, what: str) -> list[str]:
    if not isinstance(v, list) or not v or len(v) > 15 or not all(isinstance(x, str) and x.strip() for x in v):
        raise _bad(f"Choose at least one {what}.")
    return [x.strip() for x in v]


def _int(v, lo: int, hi: int, what: str) -> int:
    if isinstance(v, bool) or not isinstance(v, (int, float)) or int(v) != v or not lo <= v <= hi:
        raise _bad(f"{what} must be a whole number from {lo} to {hi}.")
    return int(v)


def clean_rule(db: Session, r: RuleIn) -> dict:
    """Check one rule and store it in the engine's spelling. Unknown names are refused, never guessed."""
    f, v = r.field, r.value
    if r.operator != OPERATOR[f]:
        raise _bad(f"Use the '{OPERATOR[f]}' operator for {f}.")
    if f == "field_of_study":
        names = []
        for name in _str_list(v, "field of study"):
            row = db.scalar(select(FieldOfStudy).where(func.lower(FieldOfStudy.name) == name.lower()))
            if row is None:
                raise _bad(f"Unknown field of study: {name}.")
            names.append(row.name)
        v = names
    elif f == "qualification":
        v = NQF_TO_NAME.get(v, v) if isinstance(v, int) and not isinstance(v, bool) else v
        if v not in QUALIFICATION_LEVELS:
            raise _bad("Choose a qualification level (matric to doctorate).")
    elif f == "min_average":
        v = _int(v, 0, 100, "The minimum average")
    elif f == "employment":
        v = _str_list(v, "employment status")
        if not set(v) <= EMPLOYMENT:
            raise _bad("Employment must be unemployed, employed, student or self_employed.")
    elif f == "location":
        known = {p.lower(): p for p in PROVINCES}
        v = _str_list(v, "province")
        if any(p.lower() not in known for p in v):
            raise _bad("Location must be South African province names.")
        v = [known[p.lower()] for p in v]
    elif f == "age_range":
        if not isinstance(v, list) or len(v) != 2 or v == [None, None]:
            raise _bad("An age range needs a minimum, a maximum or both.")
        lo, hi = (None if x is None else _int(x, 15, 70, "Age") for x in v)
        if lo is not None and hi is not None and lo > hi:
            raise _bad("The minimum age is above the maximum.")
        v = [lo, hi]
    elif f in ("min_experience_months", "max_experience_months"):
        v = _int(v, 0, 600, "Experience (months)")
    elif f == "skill":
        if not isinstance(v, str) or db.get(Skill, v) is None:
            raise _bad(f"Unknown skill: {v}.")
    elif f == "certificate":
        row = db.scalar(select(Certificate).where(func.lower(Certificate.name) == str(v).strip().lower()))
        if row is None:
            raise _bad(f"Unknown certificate: {v}.")
        v = row.name
    return {"field": f, "operator": OPERATOR[f], "value": v}


def _rule_data(rules: list[dict]) -> list[RuleData]:
    return [RuleData(r["field"], r["operator"], r["value"]) for r in rules]


# ---------- Reading ----------

def _own_listings(db: Session, partner: Partner) -> list[Opportunity]:
    return list(db.scalars(select(Opportunity)
                           .where(Opportunity.partner_id == partner.id, Opportunity.status != "blocked")
                           .options(selectinload(Opportunity.current).selectinload(AdvertVersion.rules))))


def _applications_by_listing(db: Session, opp_ids: list[uuid.UUID]) -> dict[uuid.UUID, list[Application]]:
    out: dict[uuid.UUID, list[Application]] = defaultdict(list)
    if opp_ids:
        for a in db.scalars(select(Application).where(Application.opportunity_id.in_(opp_ids))
                            .options(selectinload(Application.opportunity))):
            out[a.opportunity_id].append(a)
    return out


def _overdue_count(db: Session, partner: Partner, now: date) -> int:
    apps = db.scalars(select(Application).join(Opportunity).where(Opportunity.partner_id == partner.id)
                      .options(selectinload(Application.opportunity)))
    return sum(is_overdue(a, a.opportunity, now) for a in apps)


def _with_video(db: Session, user_ids) -> set[uuid.UUID]:
    """Which of these applicants recorded an introduction video (without loading the videos)."""
    return media.owners(db, IntroVideo, user_ids)


def _is_closed(o: Opportunity, now: date) -> bool:
    return o.status == "closed" or (o.closes_on is not None and o.closes_on < now)


@router.get("/overview", response_model=PartnerOverviewOut)
def overview(who: tuple[User, Partner] = Depends(current_partner), db: Session = Depends(get_db),
             now: date = Depends(today)) -> PartnerOverviewOut:
    """Your listings, each with its pre-screened applicants and how many candidates already qualify."""
    _, partner = who
    opps = _own_listings(db, partner)
    apps = _applications_by_listing(db, [o.id for o in opps])
    pool = candidate_pool(db)
    everyone = [a.user_id for xs in apps.values() for a in xs]
    videos, photos = _with_video(db, everyone), media.owners(db, ProfilePhoto, everyone)
    listings = []
    for o in opps:
        applicants = sorted(apps.get(o.id, []), key=lambda a: -a.readiness_pct)
        listings.append(PartnerListingOut(
            id=o.id, title=o.title, type=o.type, level=o.level, closes_on=o.closes_on, closed=_is_closed(o, now),
            status=o.status, feedback_due_on=feedback_due_on(o),
            rules=[RuleOut.model_validate(r) for r in o.rules],
            applicants=[partner_application_out(a, now, a.user_id in videos, a.user_id in photos) for a in applicants],
            pool=pool_stats(pool, [RuleData(r.kind, r.operator, r.value, r.id) for r in o.rules], now),
            invited=o.invited_count,
        ))
    # Closed listings first (that's where feedback is due), then by closing date.
    listings.sort(key=lambda x: (not x.closed, x.closes_on or date.max))
    every = [a for x in listings for a in x.applicants]
    overdue = sum(a.overdue for a in every)
    courses = db.scalars(select(Certificate).order_by(Certificate.name))
    return PartnerOverviewOut(
        org=partner.organisation, listings=listings,
        stats=PartnerStatsOut(applicants=len(every), feedback_given=sum(a.feedback is not None for a in every),
                              overdue=overdue, due_days=get_settings().feedback_due_days),
        can_post=overdue == 0,
        verified=partner.verified_at is not None,
        organisation=organisation_out(db, partner),
        courses=[CourseOut(id=str(c.id), name=c.name, provider=c.provider) for c in courses],
    )


@router.post("/preview", response_model=PoolOut)
def preview(body: PreviewIn, _: tuple[User, Partner] = Depends(current_partner), db: Session = Depends(get_db),
            now: date = Depends(today)) -> PoolOut:
    """While filling in a role: how many candidates already meet these rules. Counts only."""
    rules = [clean_rule(db, r) for r in body.rules]
    return pool_stats(candidate_pool(db), _rule_data(rules), now)


# ---------- Writing ----------

@router.post("/listings", response_model=ListingCreatedOut, status_code=status.HTTP_201_CREATED)
def post_listing(body: ListingIn, who: tuple[User, Partner] = Depends(current_partner),
                 db: Session = Depends(get_db), now: date = Depends(today)) -> ListingCreatedOut:
    """Post a role. A person typed these rules, so there is no AI extraction step. A verified organisation's
    listing goes live straight away; until the organisation is verified, it waits in the review queue.

    Refused while any applicant's feedback is overdue, and for adverts that ask applicants for money (BR-08).
    """
    user, partner = who
    overdue = _overdue_count(db, partner, now)
    if overdue:
        raise HTTPException(status.HTTP_409_CONFLICT,
                            f"Give feedback to {overdue} overdue applicant{'' if overdue == 1 else 's'} "
                            "before posting a new listing.")
    if body.closes_on < now:
        raise _bad("Choose a closing date from today onwards.")
    if detect_fee(body.advert_text) or detect_fee(body.pay or ""):
        raise _bad("Listings may not ask applicants to pay. Remove the fee and try again.")
    rules = [clean_rule(db, r) for r in body.rules]
    provinces = next((r["value"] for r in rules if r["field"] == "location"), [])

    title = " ".join(body.title.split())
    slug = re.sub(r"[^a-z0-9]+", "-", f"{partner.organisation} {title}".lower()).strip("-")[:60]
    opp = Opportunity(
        id=uuid.uuid4(), slug=f"{slug}-{uuid.uuid4().hex[:6]}", partner_id=partner.id, type=body.type, title=title,
        organisation=partner.organisation, official_url=body.official_url, closes_on=body.closes_on,
        verified_on=now if partner.verified_at else None, status="live" if partner.verified_at else "pending",
        province=provinces[0] if len(provinces) == 1 else None,
        level=body.level, pay=body.pay, duration=body.duration, current_advert_version=1,
    )
    db.add(opp)
    db.flush()  # opportunity, then its version, then what points at the version
    docs = [("cv", None), ("certified_id_copy", get_settings().certified_copy_default_days)]
    advert = body.advert_text.strip() or (
        advert_from({"organisation": partner.organisation, "title": title, "rules": rules,
                     "required_documents": [{"document_type": d} for d, _ in docs]})
        + f" Closing date: {body.closes_on.day} {body.closes_on.strftime('%B %Y')}.")
    version = AdvertVersion(opportunity_id=opp.id, version=1, advert_text=advert, verified_on=now)
    version.rules = [Rule(kind=r["field"], operator=r["operator"], value=r["value"], confidence=1.0, reviewed=True)
                     for r in rules]
    version.required_documents = [RequiredDocument(document_type=d, max_age_days=days) for d, days in docs]
    db.add(version)
    db.flush()
    if partner.verified_at:
        db.add(ListingDecision(opportunity_id=opp.id, admin_id=None, decision="publish",
                               reason=f"Posted by verified partner {partner.organisation} (account {user.id})."))
        enqueue_graph_event(db, opp, "published")
    db.commit()
    return ListingCreatedOut(id=opp.id, pool=pool_stats(candidate_pool(db), _rule_data(rules), now), status=opp.status)


def _own_listing(db: Session, partner: Partner, opp_id: uuid.UUID) -> Opportunity:
    opp = db.get(Opportunity, opp_id)
    if opp is None or opp.partner_id != partner.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Listing not found.")
    return opp


@router.post("/listings/{opp_id}/invite")
def invite_qualified(opp_id: uuid.UUID, who: tuple[User, Partner] = Depends(current_partner),
                     db: Session = Depends(get_db), now: date = Depends(today)) -> dict:
    """Record an invitation to everyone who already qualifies. The partner never learns who they are.

    Sending the invitation itself (push or email) arrives with the notification worker; for now the
    count is recorded and the listing already shows in those candidates' matches.
    """
    _, partner = who
    opp = _own_listing(db, partner, opp_id)
    if opp.status != "live" or _is_closed(opp, now):
        raise HTTPException(status.HTTP_409_CONFLICT, "Invite candidates while the listing is open.")
    rules = [RuleData(r.kind, r.operator, r.value, r.id) for r in opp.rules]
    opp.invited_count = pool_stats(candidate_pool(db), rules, now).qualified
    db.commit()
    return {"invited": opp.invited_count}


@router.post("/applications/{app_id}/status", response_model=PartnerApplicationOut)
def set_status(app_id: uuid.UUID, body: StatusIn, who: tuple[User, Partner] = Depends(current_partner),
               db: Session = Depends(get_db), now: date = Depends(today)) -> PartnerApplicationOut:
    """Move an applicant on. Closing an application (unsuccessful or successful) needs feedback: a reason
    and at least 40 characters the applicant can act on. An interview needs a date and a Teams or Google
    Meet link, or an address; it shows in the applicant's calendar."""
    _, partner = who
    a = db.get(Application, app_id)
    if a is None or a.opportunity.partner_id != partner.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Application not found.")
    if a.feedback is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Feedback was already sent, so this application is closed.")

    if body.status in ("unsuccessful", "successful"):
        fb = body.feedback
        if fb is None:
            raise _bad("Write feedback for the applicant.")
        reasons = [r.strip() for r in fb.reasons if r.strip()]
        if body.status == "unsuccessful" and not reasons:
            raise _bad("Choose at least one reason.")
        message = fb.message.strip()
        if len(message) < MIN_FEEDBACK:
            raise _bad(f"Write at least {MIN_FEEDBACK} characters of feedback the applicant can act on.")
        a.feedback = {"reasons": reasons or ["Offer made"], "message": message,
                      "next_step": fb.next_step.model_dump() if fb.next_step else None,
                      "given_on": now.isoformat(), "given_by": partner.organisation}
    elif body.status == "interview":
        iv = body.interview
        if iv is None:
            raise _bad("Choose an interview date.")
        if iv.date < now:
            raise _bad("Choose an interview date from today onwards.")
        online = iv.mode in MEETING_LINK
        if online and not MEETING_LINK[iv.mode].match(iv.link.strip()):
            raise _bad(f"Add the {MEETING_NAME[iv.mode]} link.")
        if not online and len(iv.place.strip()) <= 3:
            raise _bad("Add the interview address.")
        a.interview = {"date": iv.date.isoformat(), "time": iv.time, "duration": iv.duration, "mode": iv.mode,
                       "link": iv.link.strip() if online else "",
                       "place": MEETING_NAME[iv.mode] if online else iv.place.strip(), "notes": iv.notes.strip()}

    history = list(a.history or [])
    for s in (a.status, body.status):
        if s not in history:
            history.append(s)
    a.history = history
    a.status = body.status
    db.commit()
    db.refresh(a)
    return partner_application_out(a, now, a.user_id in _with_video(db, [a.user_id]),
                                   a.user_id in media.owners(db, ProfilePhoto, [a.user_id]))


def _shared_media(db: Session, partner: Partner, app_id: uuid.UUID, model, missing: str) -> Response:
    """An applicant's photo or video: only for your own listing, and only while their consent to share
    their profile with you (BR-13) stands."""
    a = db.get(Application, app_id)
    if a is None or a.opportunity.partner_id != partner.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Application not found.")
    shared = db.scalar(select(ConsentRecord.id).where(
        ConsentRecord.user_id == a.user_id, ConsentRecord.purpose == "partner_share",
        ConsentRecord.opportunity_id == a.opportunity_id, ConsentRecord.revoked_at.is_(None)))
    if not shared:
        raise HTTPException(status.HTTP_404_NOT_FOUND, missing)
    return media.serve(db, model, a.user_id, missing)


@router.get("/applications/{app_id}/intro-video")
def applicant_intro_video(app_id: uuid.UUID, who: tuple[User, Partner] = Depends(current_partner),
                          db: Session = Depends(get_db)) -> Response:
    """Watch an applicant's introduction video (your own listings, while their consent stands)."""
    return _shared_media(db, who[1], app_id, IntroVideo, "This applicant hasn't shared an introduction video.")


@router.get("/applications/{app_id}/photo")
def applicant_photo(app_id: uuid.UUID, who: tuple[User, Partner] = Depends(current_partner),
                    db: Session = Depends(get_db)) -> Response:
    """An applicant's profile photo (your own listings, while their consent stands)."""
    return _shared_media(db, who[1], app_id, ProfilePhoto, "This applicant hasn't added a photo.")


@router.put("/organisation", response_model=OrganisationOut)
def update_organisation(body: OrganisationIn, who: tuple[User, Partner] = Depends(current_partner),
                        db: Session = Depends(get_db)) -> OrganisationOut:
    """Send your CIPC registration number and website for verification. Changing them after
    verification sends the organisation back for review."""
    _, partner = who
    if (partner.registration_number, partner.website) != (body.registration_number, body.website):
        partner.verified_at = None
        partner.verified_by = None
    partner.registration_number, partner.website = body.registration_number, body.website
    db.commit()
    return organisation_out(db, partner)
