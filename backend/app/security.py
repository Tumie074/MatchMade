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


# ---------- Sign in with Google: verify the ID token ourselves (RS256, Google's published keys) ----------
GOOGLE_ISSUERS = ("accounts.google.com", "https://accounts.google.com")
GOOGLE_CERTS = "https://www.googleapis.com/oauth2/v3/certs"
_google_keys = None


def google_keys():
    """Google's signing keys, fetched once and cached (PyJWKClient refreshes when Google rotates them)."""
    global _google_keys
    if _google_keys is None:
        _google_keys = jwt.PyJWKClient(GOOGLE_CERTS, cache_keys=True, lifespan=3600)
    return _google_keys


def verify_google_token(token: str) -> dict:
    client_id = get_settings().google_client_id
    if not client_id:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Google sign-in isn't set up on this server.")
    try:
        key = google_keys().get_signing_key_from_jwt(token).key
        claims = jwt.decode(token, key, algorithms=["RS256"], audience=client_id, issuer=GOOGLE_ISSUERS,
                            options={"require": ["exp", "iat", "iss", "aud", "sub", "email"]}, leeway=30)
    except jwt.PyJWKClientError:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Couldn't reach Google to check the sign-in. Try again.") from None
    except jwt.InvalidTokenError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Google sign-in failed. Please try again.") from None
    if claims.get("email_verified") is not True:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Your Google email isn't verified yet.")
    return claims
