"""The signed-in young person's own data: consent, profile, documents, export and delete."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Document, Profile, User
from ..schemas import ConsentIn, DocumentIn, DocumentOut, ProfileIn, ProfileOut, UserOut
from ..security import consented_youth, current_user, youth_user

router = APIRouter(tags=["me"])


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)) -> User:
    return user


@router.post("/consent", response_model=UserOut)
def give_consent(_: ConsentIn, user: User = Depends(youth_user), db: Session = Depends(get_db)) -> User:
    """Record POPIA consent before any profile data is stored (FR-01)."""
    if user.consent_given_at is None:
        user.consent_given_at = datetime.now(timezone.utc)
        db.commit()
    return user


@router.get("/me/profile", response_model=ProfileOut)
def get_profile(user: User = Depends(consented_youth)) -> ProfileOut:
    return ProfileOut.model_validate(user.profile) if user.profile else ProfileOut()


@router.put("/me/profile", response_model=ProfileOut)
def put_profile(body: ProfileIn, user: User = Depends(consented_youth), db: Session = Depends(get_db)) -> Profile:
    profile = user.profile or Profile(user_id=user.id)
    for key, value in body.model_dump().items():
        setattr(profile, key, value)
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(user: User = Depends(youth_user), db: Session = Depends(get_db)) -> Response:
    """Delete the account, profile, documents, saved items and matches (FR-03, POPIA)."""
    db.delete(user)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me/export")
def export_my_data(user: User = Depends(youth_user)) -> dict:
    """Everything we hold about the user, as JSON (POPIA right of access, FR-03)."""
    return {
        "account": UserOut.model_validate(user).model_dump(mode="json"),
        "profile": ProfileOut.model_validate(user.profile).model_dump(mode="json") if user.profile else None,
        "documents": [DocumentOut.model_validate(d).model_dump(mode="json") for d in user.documents],
        "saved": [s.opportunity_id for s in user.saved],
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
def delete_document(doc_id: int, user: User = Depends(consented_youth), db: Session = Depends(get_db)) -> Response:
    doc = db.get(Document, doc_id)
    if doc is None or doc.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Document not found.")
    db.delete(doc)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
