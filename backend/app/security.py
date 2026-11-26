"""Password hashing, JWT access tokens and role checks (deny by default)."""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime, timedelta, timezone

import uuid

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from .config import get_settings
from .db import get_db
from .models import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str | None) -> bool:
    if not password_hash:
        return False
    try:
        return bcrypt.checkpw(password.encode(), password_hash.encode())
    except ValueError:
        return False


def create_access_token(user: User) -> str:
    s = get_settings()
    exp = datetime.now(timezone.utc) + timedelta(minutes=s.access_token_minutes)
    return jwt.encode({"sub": str(user.id), "role": user.role, "exp": exp}, s.jwt_secret, algorithm=s.jwt_algorithm)


def current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    s = get_settings()
    unauthorised = HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in again.",
                                 headers={"WWW-Authenticate": "Bearer"})
    try:
        payload = jwt.decode(token, s.jwt_secret, algorithms=[s.jwt_algorithm])
        user = db.get(User, uuid.UUID(payload["sub"]))
    except (jwt.PyJWTError, KeyError, ValueError):
        raise unauthorised from None
    if user is None or user.deleted_at is not None:
        raise unauthorised
    return user


def require_role(*roles: str) -> Callable[..., User]:
    """Allow only the named roles. Every protected endpoint names its roles explicitly."""

    def checker(user: User = Depends(current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "You don't have access to this.")
        return user

    return checker


youth_user = require_role("youth", "founder")
partner_user = require_role("partner")
admin_user = require_role("admin")


def consented_youth(user: User = Depends(youth_user)) -> User:
    """POPIA: no profile data is stored before consent (FR-01)."""
    if user.consent_given_at is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Please give consent before we store your details.")
    return user
