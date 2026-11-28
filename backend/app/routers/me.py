"""The signed-in young person's own data: consent, profile, documents, export and delete."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..engine.matching import NQF, NQF_TO_NAME
from ..models import (
    Application,
    ConsentRecord,
    Document,
    IntroVideo,
    MatchResult,
    NotificationPreference,
    ProfilePhoto,
    Opportunity,
    Profile,
    SavedItem,
    User,
)
from ..schemas import (
    ConsentIn, ConsentOut, DocumentIn, DocumentOut, IntroVideoInfo, PrefIn, ProfileIn, ProfileOut, UserOut,
)
from ..services import skills_for
from ..security import consented_youth, current_user, youth_user

router = APIRouter(tags=["me"])


def _profile_out(p: Profile | None, db: Session | None = None) -> ProfileOut:
    if p is None:
        return ProfileOut()
    data = {k: getattr(p, k) for k in ProfileIn.model_fields}
    data = {k: v for k, v in data.items() if v is not None}
    data["qualification_level"] = NQF_TO_NAME.get(p.qualification_level) if p.qualification_level else None
    data["average_pct"] = round(p.average_pct) if p.average_pct is not None else None
    taught = list(skills_for(db, list(p.certificates or []))) if db is not None else []
    return ProfileOut(**data, updated_at=p.updated_at, certificate_skills=taught)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)) -> User:
    return user


@router.post("/consent", response_model=UserOut)
def give_consent(body: ConsentIn, user: User = Depends(youth_user), db: Session = Depends(get_db)) -> User:
    """Record consent with the policy version: POPIA processing before any profile data is stored (FR-01),
    or sharing the profile with the partner behind one listing (BR-13)."""
    version = get_settings().privacy_policy_version
    if body.consent_type == "popia":
        if user.consent_given_at is None:
            user.consent_given_at = datetime.now(timezone.utc)
            db.add(ConsentRecord(user_id=user.id, purpose="popia_processing", policy_version=version))
    else:
        if user.consent_given_at is None:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Please give consent before we store your details.")
        if body.opportunity_id is None or db.get(Opportunity, body.opportunity_id) is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Choose the listing you're sharing with.")
        exists = db.scalar(select(ConsentRecord).where(
            ConsentRecord.user_id == user.id, ConsentRecord.purpose == "partner_share",
            ConsentRecord.opportunity_id == body.opportunity_id, ConsentRecord.revoked_at.is_(None)))
        if exists is None:
            db.add(ConsentRecord(user_id=user.id, purpose="partner_share", opportunity_id=body.opportunity_id,
                                 policy_version=version))
    db.commit()
    return user


@router.get("/consent", response_model=list[ConsentOut])
def list_consent(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[ConsentOut]:
    """The consents this user has given and not withdrawn."""
    rows = db.scalars(select(ConsentRecord).where(ConsentRecord.user_id == user.id,
                                                  ConsentRecord.revoked_at.is_(None)))
    return [ConsentOut(consent_type="popia" if c.purpose == "popia_processing" else c.purpose,
                       opportunity_id=c.opportunity_id, consent_given_at=c.granted_at,
                       policy_version=c.policy_version) for c in rows]


@router.get("/me/notification-preferences", response_model=list[PrefIn])
def get_prefs(user: User = Depends(consented_youth), db: Session = Depends(get_db)) -> list[PrefIn]:
    """Reminder settings per channel (push, email, calendar file). Defaults: on, 7, 3 and 1 days before."""
    rows = {r.channel: r for r in db.scalars(select(NotificationPreference)
                                             .where(NotificationPreference.user_id == user.id))}
    defaults = {"push": True, "email": True, "ics": False}
    return [PrefIn(channel=ch, enabled=rows[ch].reminders_enabled if ch in rows else on,
                   offsets_days=list(rows[ch].offsets_days) if ch in rows else ([7, 3, 1] if ch != "ics" else [1]))
            for ch, on in defaults.items()]


@router.put("/me/notification-preferences", response_model=list[PrefIn])
def put_prefs(body: list[PrefIn], user: User = Depends(consented_youth),
              db: Session = Depends(get_db)) -> list[PrefIn]:
    for pref in body:
        row = db.scalar(select(NotificationPreference).where(NotificationPreference.user_id == user.id,
                                                             NotificationPreference.channel == pref.channel))
        if row is None:
            row = NotificationPreference(user_id=user.id, channel=pref.channel)
            db.add(row)
        row.reminders_enabled = pref.enabled
        row.offsets_days = sorted({d for d in pref.offsets_days if 0 < d <= 30}, reverse=True)
    db.commit()
    return get_prefs(user, db)


@router.get("/me/profile", response_model=ProfileOut)
def get_profile(user: User = Depends(consented_youth), db: Session = Depends(get_db)) -> ProfileOut:
    if user.profile is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No profile yet.")
    return _profile_out(user.profile, db)


@router.put("/me/profile", response_model=ProfileOut)
def put_profile(body: ProfileIn, user: User = Depends(consented_youth), db: Session = Depends(get_db)) -> ProfileOut:
    """Save the fields sent; fields left out keep their current value."""
    profile = user.profile or Profile(user_id=user.id)
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(profile, key, value)
    if "qualification_level" in body.model_fields_set:  # stored as an NQF level
        profile.qualification_level = NQF[body.qualification_level] if body.qualification_level else None
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return _profile_out(profile, db)


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(user: User = Depends(youth_user), db: Session = Depends(get_db)) -> Response:
    """POPIA deletion (FR-03): personal data (including applications partners could see) is deleted
    and the account is anonymised.

    Kept without personal details: the consent record (marked revoked, as proof of what was agreed)
    and any scam reports (so a listing doesn't reappear). The person can no longer sign in.
    """
    uid = user.id
    db.execute(delete(MatchResult).where(MatchResult.user_id == uid))
    db.execute(delete(Application).where(Application.user_id == uid))  # partners stop seeing them
    for item in db.scalars(select(SavedItem).where(SavedItem.user_id == uid)):
        db.delete(item)  # reminders go with it
    db.execute(delete(Document).where(Document.user_id == uid))
    db.execute(delete(IntroVideo).where(IntroVideo.user_id == uid))
    db.execute(delete(ProfilePhoto).where(ProfilePhoto.user_id == uid))
    db.execute(delete(NotificationPreference).where(NotificationPreference.user_id == uid))
    db.execute(delete(Profile).where(Profile.user_id == uid))
    now = datetime.now(timezone.utc)
    db.execute(update(ConsentRecord).where(ConsentRecord.user_id == uid, ConsentRecord.revoked_at.is_(None))
               .values(revoked_at=now))
    user.email = None
    user.phone = None
    user.password_hash = None
    user.b2c_subject_id = None
    user.deleted_at = now
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me/export")
def export_my_data(user: User = Depends(youth_user), db: Session = Depends(get_db)) -> dict:
    """Everything we hold about the user, as JSON (POPIA right of access, FR-03)."""
    consents = db.scalars(select(ConsentRecord).where(ConsentRecord.user_id == user.id))
    return {
        "account": UserOut.model_validate(user).model_dump(mode="json"),
        "profile": _profile_out(user.profile, db).model_dump(mode="json") if user.profile else None,
        "documents": [DocumentOut.model_validate(d).model_dump(mode="json") for d in user.documents],
        "saved": [str(s.opportunity_id) for s in user.saved],
        "applications": [{"opportunity_id": str(a.opportunity_id), "status": a.status,
                          "applied_on": a.applied_on.isoformat(), "shared_name": a.applicant_name,
                          "shared_area": a.applicant_area, "interview": a.interview, "feedback": a.feedback}
                         for a in db.scalars(select(Application).where(Application.user_id == user.id))],
        "intro_video": _video_info(db, user.id).model_dump(mode="json"),  # the file itself: GET /me/intro-video
        "photo": media.info(db, ProfilePhoto, user.id).model_dump(mode="json"),  # the file: GET /me/photo
        "consents": [{"purpose": c.purpose, "policy_version": c.policy_version,
                      "granted_at": c.granted_at.isoformat(),
                      "revoked_at": c.revoked_at.isoformat() if c.revoked_at else None} for c in consents],
    }


@router.get("/me/documents", response_model=list[DocumentOut])
def list_documents(user: User = Depends(consented_youth)) -> list[Document]:
    return user.documents


@router.post("/me/documents", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
def add_document(body: DocumentIn, user: User = Depends(consented_youth), db: Session = Depends(get_db)) -> Document:
    """Record a document and its certification date. File upload to MinIO comes next."""
    doc = Document(user_id=user.id, type=body.type, certified_on=body.certified_on)
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc


@router.delete("/me/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(doc_id: uuid.UUID, user: User = Depends(consented_youth),
                    db: Session = Depends(get_db)) -> Response:
    doc = db.get(Document, doc_id)
    if doc is None or doc.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Document not found.")
    db.delete(doc)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------- introduction video (005) and profile photo (006): encrypted at rest, see app/media.py ----------
from .. import media  # noqa: E402


def looks_like_video(data: bytes, content_type: str) -> bool:
    return media.sniff(data, content_type)


def _video_info(db: Session, user_id: uuid.UUID) -> IntroVideoInfo:
    return media.info(db, IntroVideo, user_id)


@router.get("/me/intro-video/info", response_model=IntroVideoInfo)
def intro_video_info(user: User = Depends(consented_youth), db: Session = Depends(get_db)) -> IntroVideoInfo:
    return media.info(db, IntroVideo, user.id)


@router.put("/me/intro-video", response_model=IntroVideoInfo)
async def put_intro_video(request: Request, user: User = Depends(consented_youth),
                          db: Session = Depends(get_db)) -> IntroVideoInfo:
    """Upload (or replace) your introduction video: send the file as the request body with its video
    Content-Type. Optional. Only partners whose listing you applied to can watch it. Encrypted at rest."""
    ctype, data = await media.read_upload(request, media.VIDEO)
    media.save(db, IntroVideo, user.id, ctype, data)
    return media.info(db, IntroVideo, user.id)


@router.get("/me/intro-video")
def get_intro_video(user: User = Depends(consented_youth), db: Session = Depends(get_db)) -> Response:
    return media.serve(db, IntroVideo, user.id, "You haven't recorded an introduction video.")


@router.delete("/me/intro-video", status_code=status.HTTP_204_NO_CONTENT)
def delete_intro_video(user: User = Depends(consented_youth), db: Session = Depends(get_db)) -> Response:
    db.execute(delete(IntroVideo).where(IntroVideo.user_id == user.id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me/photo/info", response_model=IntroVideoInfo)
def photo_info(user: User = Depends(consented_youth), db: Session = Depends(get_db)) -> IntroVideoInfo:
    return media.info(db, ProfilePhoto, user.id)


@router.put("/me/photo", response_model=IntroVideoInfo)
async def put_photo(request: Request, user: User = Depends(consented_youth),
                    db: Session = Depends(get_db)) -> IntroVideoInfo:
    """Upload (or replace) your profile photo: JPG, PNG or WebP, 2 MB at most. The app shrinks it to a
    small square first. Encrypted at rest; shown to partners only for listings you applied to."""
    ctype, data = await media.read_upload(request, media.PHOTO)
    media.save(db, ProfilePhoto, user.id, ctype, data)
    return media.info(db, ProfilePhoto, user.id)


@router.get("/me/photo")
def get_photo(user: User = Depends(consented_youth), db: Session = Depends(get_db)) -> Response:
    return media.serve(db, ProfilePhoto, user.id, "You haven't added a photo.")


@router.delete("/me/photo", status_code=status.HTTP_204_NO_CONTENT)
def delete_photo(user: User = Depends(consented_youth), db: Session = Depends(get_db)) -> Response:
    db.execute(delete(ProfilePhoto).where(ProfilePhoto.user_id == user.id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
