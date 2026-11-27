"""The signed-in young person's own data: consent, profile, documents, export and delete."""

from __future__ import annotations

import uuid
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..engine.matching import NQF, NQF_TO_NAME
from ..models import (
    ConsentRecord,
    Document,
    MatchResult,
    NotificationPreference,
    Profile,
    SavedItem,
    User,
)
from ..schemas import (
    CertificateAddIn,
    ConsentIn,
    DocumentIn,
    DocumentOut,
    ProfileIn,
    ProfileOut,
    UserOut,
)
from ..security import consented_youth, current_user, youth_user
from ..services import evaluate_for_user, store_matches, visible_opportunities

router = APIRouter(tags=["me"])


def _profile_out(p: Profile | None) -> ProfileOut:
    if p is None:
        return ProfileOut()
    data = {k: getattr(p, k) for k in ProfileIn.model_fields}
    data["qualification_level"] = NQF_TO_NAME.get(p.qualification_level) if p.qualification_level else None
    data["average_pct"] = round(p.average_pct) if p.average_pct is not None else None
    return ProfileOut(**data, updated_at=p.updated_at)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)) -> User:
    return user


@router.post("/consent", response_model=UserOut)
def give_consent(_: ConsentIn, user: User = Depends(youth_user), db: Session = Depends(get_db)) -> User:
    """Record POPIA consent before any profile data is stored (FR-01), with the policy version."""
    if user.consent_given_at is None:
        user.consent_given_at = datetime.now(timezone.utc)
        db.add(ConsentRecord(user_id=user.id, purpose="popia_processing",
                             policy_version=get_settings().privacy_policy_version))
        db.commit()
    return user


@router.get("/me/profile", response_model=ProfileOut)
def get_profile(user: User = Depends(consented_youth)) -> ProfileOut:
    return _profile_out(user.profile)


@router.put("/me/profile", response_model=ProfileOut)
def put_profile(body: ProfileIn, user: User = Depends(consented_youth), db: Session = Depends(get_db)) -> ProfileOut:
    profile = user.profile or Profile(user_id=user.id)
    for key, value in body.model_dump().items():
        setattr(profile, key, value)
    profile.qualification_level = NQF[body.qualification_level] if body.qualification_level else None  # stored as NQF
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return _profile_out(profile)


@router.post("/me/certificates", response_model=ProfileOut)
def add_certificate(
    body: CertificateAddIn,
    user: User = Depends(consented_youth),
    db: Session = Depends(get_db),
) -> ProfileOut:
    """Add a completed certificate to the user's profile and recompute matches."""
    cert = " ".join(body.name.strip().split())
    if not cert:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Certificate name cannot be blank.")

    profile = user.profile or Profile(user_id=user.id)
    certs = list(profile.certificates or [])
    if cert.lower() not in {c.lower() for c in certs}:
        certs.append(cert)
    profile.certificates = certs
    db.add(profile)
    db.commit()
    db.refresh(profile)
    db.refresh(user)

    today = date.today()
    opps = visible_opportunities(db, today)
    results = evaluate_for_user(db, user, opps, today)
    store_matches(db, user, results)

    return _profile_out(profile)


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(user: User = Depends(youth_user), db: Session = Depends(get_db)) -> Response:
    """POPIA deletion (FR-03): personal data is deleted and the account is anonymised.

    Kept without personal details: the consent record (marked revoked, as proof of what was agreed)
    and any scam reports (so a listing doesn't reappear). The person can no longer sign in.
    """
    uid = user.id
    db.execute(delete(MatchResult).where(MatchResult.user_id == uid))
    for item in db.scalars(select(SavedItem).where(SavedItem.user_id == uid)):
        db.delete(item)  # reminders go with it
    db.execute(delete(Document).where(Document.user_id == uid))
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
        "profile": _profile_out(user.profile).model_dump(mode="json") if user.profile else None,
        "documents": [DocumentOut.model_validate(d).model_dump(mode="json") for d in user.documents],
        "saved": [str(s.opportunity_id) for s in user.saved],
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
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    db.delete(doc)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)