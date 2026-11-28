"""Matches, opportunity detail, Unlock, saved items, calendar files and scam reports."""

from __future__ import annotations

import uuid
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from ..config import get_settings, today
from ..db import get_db
from ..engine.matching import CHECK, FAIL, YES
from ..engine.unlock import StepCandidate, rank_steps
from ..models import (
    Application,
    Certificate,
    ConsentRecord,
    ListingDecision,
    NotificationPreference,
    Opportunity,
    Profile,
    Reminder,
    Report,
    SavedItem,
    User,
)
from ..schemas import (
    CertificateIn,
    GraphEdgeOut,
    GraphNodeOut,
    MatchesOut,
    MatchOut,
    MyApplicationOut,
    OppType,
    OpportunitySummary,
    ReportIn,
    SavedIn,
    SavedOut,
    UnlockGraphOut,
    UnlockStepOut,
)
from ..security import consented_youth
from ..services import (
    document_data,
    enqueue_graph_event,
    evaluate_for_user,
    feedback_stats,
    trust_checks,
    is_visible,
    my_application_out,
    opportunity_data,
    profile_data,
    reminder_dates,
    report_count,
    store_matches,
    to_match_out,
    visible_opportunities,
)

router = APIRouter(tags=["opportunities"])


def _get_visible(db: Session, opp_id: uuid.UUID, now: date) -> Opportunity:
    opp = db.get(Opportunity, opp_id)
    if not is_visible(opp, now):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This opportunity isn't available.")
    return opp


@router.get("/me/matches", response_model=MatchesOut)
def my_matches(
    type: OppType | None = None,
    province: str | None = None,
    closes_before: date | None = None,
    mode: str | None = None,
    free_only: bool = False,
    user: User = Depends(consented_youth),
    db: Session = Depends(get_db),
    now: date = Depends(today),
) -> MatchesOut:
    """What the user qualifies for, with the reason for every rule (FR-04, FR-05, FR-06)."""
    opps = visible_opportunities(db, now)
    results = evaluate_for_user(db, user, opps, now)
    store_matches(db, user, results)

    saved_ids = {s.opportunity_id for s in user.saved}
    qualify, check, near = [], [], []
    for o, ev in results:
        if type and o.type != type:
            continue
        if province and o.province and o.province.lower() != province.lower():
            continue
        if closes_before and (o.closes_on is None or o.closes_on > closes_before):
            continue
        if mode and o.mode != mode:
            continue
        if free_only and o.cost_zar:
            continue
        m = to_match_out(o, ev, now, o.id in saved_ids)
        if ev.result == YES:
            qualify.append(m)
        elif ev.result == CHECK:
            check.append(m)
        elif sum(c.status == FAIL for c in ev.checks) == 1:
            near.append(m)

    soon = [m for m in qualify if m.days_left is not None and m.days_left <= 7]
    summary = f"You qualify for {len(qualify)} {'opportunity' if len(qualify) == 1 else 'opportunities'}."
    if soon:
        summary += f" {len(soon)} {'closes' if len(soon) == 1 else 'close'} within a week."
    return MatchesOut(qualify=qualify, check_needed=check, near_misses=near, summary=summary)


@router.post("/me/certificates", response_model=MatchesOut)
def add_certificate(body: CertificateIn, user: User = Depends(consented_youth), db: Session = Depends(get_db),
                    now: date = Depends(today)) -> MatchesOut:
    """"I've done this": add a certificate and get the new matches back in one call (the Unlock moment)."""
    name = " ".join(body.name.split())
    known = db.scalar(select(Certificate).where(Certificate.name.ilike(name)))
    name = known.name if known else name  # use the official spelling when we know it
    profile = user.profile or Profile(user_id=user.id)
    certs = list(profile.certificates or [])
    if name.lower() not in {c.lower() for c in certs}:
        profile.certificates = [*certs, name]
    db.add(profile)
    db.commit()
    db.refresh(user)
    return my_matches(user=user, db=db, now=now)


@router.delete("/me/certificates/{name}", response_model=MatchesOut)
def remove_certificate(name: str, user: User = Depends(consented_youth), db: Session = Depends(get_db),
                       now: date = Depends(today)) -> MatchesOut:
    """Undo: remove a certificate and get the matches back."""
    if user.profile:
        user.profile.certificates = [c for c in (user.profile.certificates or []) if c.lower() != name.lower()]
        db.commit()
        db.refresh(user)
    return my_matches(user=user, db=db, now=now)


@router.get("/opportunities/{opp_id}", response_model=MatchOut)
def opportunity_detail(opp_id: uuid.UUID, user: User = Depends(consented_youth), db: Session = Depends(get_db),
                       now: date = Depends(today)) -> MatchOut:
    """One opportunity with the rules met and not met, documents and readiness."""
    opp = _get_visible(db, opp_id, now)
    [(o, ev)] = evaluate_for_user(db, user, [opp], now)
    out = to_match_out(o, ev, now, any(s.opportunity_id == o.id for s in user.saved))
    out.advert_text = o.current.advert_text if o.current else None
    out.reported = db.scalar(select(Report.id).where(Report.opportunity_id == o.id,
                                                     Report.user_id == user.id)) is not None
    mine = db.scalar(select(Application).where(Application.user_id == user.id, Application.opportunity_id == o.id))
    out.application = my_application_out(mine, now) if mine else None
    out.feedback_stats = feedback_stats(db, o.partner_id, now) if o.partner_id else None
    out.trust = trust_checks(db, o)
    return out


# ---------- Applications: "I've applied", tracked until the partner gives feedback ----------

@router.get("/me/applications", response_model=list[MyApplicationOut])
def my_applications(user: User = Depends(consented_youth), db: Session = Depends(get_db),
                    now: date = Depends(today)) -> list[MyApplicationOut]:
    """Every application you're tracking, newest first, with interviews and feedback."""
    apps = db.scalars(select(Application).where(Application.user_id == user.id)
                      .options(selectinload(Application.opportunity))
                      .order_by(Application.applied_on.desc()))
    return [my_application_out(a, now) for a in apps]


@router.post("/me/applications/{opp_id}", response_model=MyApplicationOut, status_code=status.HTTP_201_CREATED)
def mark_applied(opp_id: uuid.UUID, user: User = Depends(consented_youth), db: Session = Depends(get_db),
                 now: date = Depends(today)) -> MyApplicationOut:
    """Track an application made on the official portal. For a partner's listing, the person must first agree
    to share their profile with that partner (BR-13); the partner then sees their name, area and match."""
    opp = _get_visible(db, opp_id, now)
    if db.scalar(select(Application.id).where(Application.user_id == user.id,
                                              Application.opportunity_id == opp.id)) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "You're already tracking this application.")
    if opp.partner_id is not None and db.scalar(select(ConsentRecord.id).where(
            ConsentRecord.user_id == user.id, ConsentRecord.purpose == "partner_share",
            ConsentRecord.opportunity_id == opp.id, ConsentRecord.revoked_at.is_(None))) is None:
        raise HTTPException(status.HTTP_409_CONFLICT,
                            f"Share your profile with {opp.organisation} first, so they can give you feedback.")
    [(o, ev)] = evaluate_for_user(db, user, [opp], now)
    p = user.profile
    app_row = Application(
        user_id=user.id, opportunity_id=o.id, advert_version=o.current_advert_version, status="submitted",
        applicant_name=(p.display_name if p and p.display_name else "Applicant"),
        applicant_area=p.area if p else None, rules_met=sum(c.status == "pass" for c in ev.checks),
        rules_total=len(ev.checks), readiness_pct=ev.readiness_pct, history=[], applied_on=now,
    )
    db.add(app_row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "You're already tracking this application.") from None
    db.refresh(app_row)
    return my_application_out(app_row, now)


def _unlock(db: Session, user: User, now: date):
    opps = visible_opportunities(db, now)
    certs = list(db.scalars(select(Certificate)))
    candidates = [StepCandidate(c.name, c.cost_zar, c.duration_hours, c.url, tuple(c.skills or ())) for c in certs]
    steps = rank_steps(profile_data(db, user.profile), [opportunity_data(o) for o in opps], candidates,
                       document_data(user.documents), now)
    providers = {c.name: c.provider for c in certs}
    return steps, {o.id: o for o in opps}, providers


@router.get("/me/unlock", response_model=list[UnlockStepOut])
def my_unlock(user: User = Depends(consented_youth), db: Session = Depends(get_db),
              now: date = Depends(today)) -> list[UnlockStepOut]:
    """Next steps ranked by how many new opportunities they open, then cost, then time (FR-09, BR-07)."""
    steps, by_id, providers = _unlock(db, user, now)
    return [UnlockStepOut(**s.__dict__, provider=providers.get(s.name),
                          opens_listings=[OpportunitySummary.model_validate(by_id[i]) for i in s.opportunity_ids])
            for s in steps]


@router.get("/me/unlock/graph", response_model=UnlockGraphOut)
def my_unlock_graph(user: User = Depends(consented_youth), db: Session = Depends(get_db),
                    now: date = Depends(today)) -> UnlockGraphOut:
    """You -> next certificates -> the opportunities each one opens (FR-22)."""
    steps, by_id, _ = _unlock(db, user, now)
    nodes = [GraphNodeOut(id="you", label="You", type="you")]
    edges: list[GraphEdgeOut] = []
    seen: set = set()
    for i, s in enumerate(steps[:3]):
        cid = f"cert-{i}"
        nodes.append(GraphNodeOut(id=cid, label=s.name, type="certificate"))
        edges.append(GraphEdgeOut(source="you", target=cid, type="next_step"))
        for oid in s.opportunity_ids:
            if oid not in seen:
                seen.add(oid)
                nodes.append(GraphNodeOut(id=f"opp-{oid}", label=by_id[oid].title, type="opportunity"))
            edges.append(GraphEdgeOut(source=cid, target=f"opp-{oid}", type="opens"))
    return UnlockGraphOut(nodes=nodes, edges=edges)


def _saved_out(item: SavedItem) -> SavedOut:
    return SavedOut(opportunity=OpportunitySummary.model_validate(item.opportunity),
                    reminders_on=bool(item.reminders),
                    reminder_dates=sorted({r.remind_on for r in item.reminders}))


@router.get("/me/saved", response_model=list[SavedOut])
def list_saved(user: User = Depends(consented_youth), now: date = Depends(today)) -> list[SavedOut]:
    items = [s for s in user.saved if s.opportunity.closes_on is None or s.opportunity.closes_on >= now]
    items.sort(key=lambda s: (s.opportunity.closes_on is None, s.opportunity.closes_on or date.max))
    return [_saved_out(s) for s in items]


@router.post("/me/saved/{opp_id}", response_model=SavedOut, status_code=status.HTTP_201_CREATED)
def save(opp_id: uuid.UUID, body: SavedIn | None = None, user: User = Depends(consented_youth),
         db: Session = Depends(get_db), now: date = Depends(today)) -> SavedOut:
    """Save an opportunity; reminders are scheduled 7, 3 and 1 days before it closes (BR-11)."""
    opp = _get_visible(db, opp_id, now)
    item = db.scalar(select(SavedItem).where(SavedItem.user_id == user.id, SavedItem.opportunity_id == opp.id))
    if item is None:
        item = SavedItem(user_id=user.id, opportunity_id=opp.id)
        db.add(item)
        db.flush()
    pref = db.scalar(select(NotificationPreference).where(NotificationPreference.user_id == user.id,
                                                          NotificationPreference.channel == "push"))
    want = (body.reminders_on if body else True) and (pref is None or pref.reminders_enabled)
    for r in list(item.reminders):
        if r.sent_at is None:
            item.reminders.remove(r)
    db.flush()
    if want:
        for offset, when in reminder_dates(opp.closes_on, now):
            item.reminders.append(Reminder(remind_on=when, offset_days=offset, channel="push"))
    db.commit()
    db.refresh(item)
    return _saved_out(item)


@router.delete("/me/saved/{opp_id}", status_code=status.HTTP_204_NO_CONTENT)
def unsave(opp_id: uuid.UUID, user: User = Depends(consented_youth), db: Session = Depends(get_db)) -> Response:
    item = db.scalar(select(SavedItem).where(SavedItem.user_id == user.id, SavedItem.opportunity_id == opp_id))
    if item:
        db.delete(item)
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _ics_text(text: str) -> str:
    return text.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


@router.get("/me/saved/{opp_id}/calendar.ics")
def calendar_file(opp_id: uuid.UUID, user: User = Depends(consented_youth),
                  db: Session = Depends(get_db)) -> Response:
    """A calendar file for the closing date, with a reminder the day before (FR-14)."""
    item = db.scalar(select(SavedItem).where(SavedItem.user_id == user.id, SavedItem.opportunity_id == opp_id))
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Save this opportunity first.")
    o = item.opportunity
    if o.closes_on is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "This opportunity has no closing date.")
    day = o.closes_on.strftime("%Y%m%d")
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    lines = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Match Made//EN", "BEGIN:VEVENT",
        f"UID:matchmade-{o.id}-{user.id}@matchmade", f"DTSTAMP:{stamp}",
        f"DTSTART;VALUE=DATE:{day}",
        f"SUMMARY:{_ics_text('Closes: ' + o.title + ' (' + o.organisation + ')')}",
        f"DESCRIPTION:{_ics_text('Apply on the official portal: ' + (o.official_url or 'see the advert'))}",
        "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:Closes tomorrow", "END:VALARM",
        "END:VEVENT", "END:VCALENDAR",
    ]
    return Response("\r\n".join(lines) + "\r\n", media_type="text/calendar",
                    headers={"Content-Disposition": f'attachment; filename="matchmade-{o.id}.ics"'})


@router.post("/opportunities/{opp_id}/reports", status_code=status.HTTP_201_CREATED)
def report_listing(opp_id: uuid.UUID, body: ReportIn, user: User = Depends(consented_youth),
                   db: Session = Depends(get_db)) -> dict:
    """Report a suspicious listing. At 3 reports it is hidden until an admin reviews it (FR-12, BR-10)."""
    opp = db.get(Opportunity, opp_id)
    if opp is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Opportunity not found.")
    db.add(Report(opportunity_id=opp.id, user_id=user.id, reason=body.reason))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return {"status": "already_reported", "hidden": opp.status != "live"}
    count = report_count(db, opp.id)
    if opp.status == "live" and count >= get_settings().report_hide_threshold:
        opp.status = "hidden"
        db.add(ListingDecision(opportunity_id=opp.id, admin_id=None, decision="hide",
                               reason=f"Hidden automatically after {count} reports (BR-10)."))
        enqueue_graph_event(db, opp, "hidden")
        db.commit()
    return {"status": "reported", "hidden": opp.status != "live"}
