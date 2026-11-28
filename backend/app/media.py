"""Personal media: the profile photo and the introduction video. Both are optional, checked to really be
the file type they claim, size-limited, and encrypted at rest (app/crypto.py)."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .crypto import decrypt, encrypt
from .schemas import IntroVideoInfo

VIDEO = {"types": {"video/webm", "video/mp4", "video/quicktime"}, "max": 20 * 1024 * 1024,
         "wrong_type": "Upload a WebM or MP4 video.", "too_big": "That video is too big. Keep it under a minute.",
         "not_real": "That file isn't a video we can play."}
PHOTO = {"types": {"image/jpeg", "image/png", "image/webp"}, "max": 2 * 1024 * 1024,
         "wrong_type": "Upload a JPG, PNG or WebP photo.", "too_big": "That photo is too big (2 MB at most).",
         "not_real": "That file isn't a photo we can show."}


def sniff(data: bytes, content_type: str) -> bool:
    """Check the file starts the way its claimed type does, so nothing else can be stored and served back."""
    head = data[:16]
    return {
        "video/webm": head[:4] == b"\x1a\x45\xdf\xa3",
        "video/mp4": head[4:8] == b"ftyp",
        "video/quicktime": head[4:8] == b"ftyp",
        "image/jpeg": head[:3] == b"\xff\xd8\xff",
        "image/png": head[:8] == b"\x89PNG\r\n\x1a\n",
        "image/webp": head[:4] == b"RIFF" and head[8:12] == b"WEBP",
    }.get(content_type, False)


async def read_upload(request: Request, kind: dict) -> tuple[str, bytes]:
    ctype = request.headers.get("content-type", "").split(";")[0].strip().lower()
    if ctype not in kind["types"]:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, kind["wrong_type"])
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > kind["max"]:
            raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, kind["too_big"])
    if not data or not sniff(bytes(data), ctype):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, kind["not_real"])
    return ctype, bytes(data)


def save(db: Session, model, user_id: uuid.UUID, ctype: str, data: bytes) -> None:
    row = db.get(model, user_id)
    if row is None:
        row = model(user_id=user_id)
        db.add(row)
    row.content_type, row.data, row.size_bytes = ctype, encrypt(data), len(data)
    row.created_at = datetime.now(timezone.utc)
    db.commit()


def info(db: Session, model, user_id: uuid.UUID) -> IntroVideoInfo:
    row = db.execute(select(model.size_bytes, model.content_type, model.created_at)
                     .where(model.user_id == user_id)).first()
    if row is None:
        return IntroVideoInfo(exists=False)
    return IntroVideoInfo(exists=True, size_bytes=row.size_bytes, content_type=row.content_type,
                          created_at=row.created_at)


def serve(db: Session, model, user_id: uuid.UUID, missing: str) -> Response:
    row = db.get(model, user_id)
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, missing)
    return Response(content=decrypt(row.data), media_type=row.content_type,
                    headers={"Cache-Control": "private, no-store"})


def owners(db: Session, model, user_ids) -> set[uuid.UUID]:
    """Which of these users have one (without loading the files)."""
    ids = list(set(user_ids))
    return set(db.scalars(select(model.user_id).where(model.user_id.in_(ids)))) if ids else set()
