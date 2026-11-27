from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import User
from ..rate_limit import limit_login
from ..schemas import LoginIn, RegisterIn, TokenOut
from ..security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(limit_login)])
def register(body: RegisterIn, db: Session = Depends(get_db)) -> TokenOut:
    """Create a youth or founder account. Partner and admin accounts are created by admins."""
    email = body.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists.")
    user = User(email=email, password_hash=hash_password(body.password), role=body.role)
    db.add(user)
    db.commit()
    return TokenOut(access_token=create_access_token(user), role=user.role)


@router.post(
    "/login", response_model=TokenOut, dependencies=[Depends(limit_login)],
    openapi_extra={"requestBody": {"content": {
        "application/x-www-form-urlencoded": {"schema": {"type": "object", "required": ["username", "password"],
            "properties": {"username": {"type": "string"}, "password": {"type": "string"}}}},
        "application/json": {"schema": {"type": "object", "required": ["email", "password"],
            "properties": {"email": {"type": "string"}, "password": {"type": "string"}}}},
    }}},
)
async def login(request: Request, db: Session = Depends(get_db)) -> TokenOut:
    """Sign in. The app sends JSON `{email, password}`; the /docs Authorize button sends a form."""
    try:
        if "application/json" in request.headers.get("content-type", ""):
            body = LoginIn.model_validate(await request.json())
            email, password = body.email, body.password
        else:
            form = await request.form()
            email = str(form.get("username") or form.get("email") or "")
            password = str(form.get("password") or "")
    except (ValueError, ValidationError):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Send an email and a password.") from None
    user = db.scalar(select(User).where(User.email == email.strip().lower()))
    if user is None or user.deleted_at is not None or not verify_password(password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong email or password.")
    return TokenOut(access_token=create_access_token(user), role=user.role)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout() -> Response:
    """Tokens are short-lived and kept by the app; signing out just forgets them on the device."""
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/refresh")
def refresh() -> None:
    """Refresh tokens come in a later release. The app then asks the user to sign in again."""
    raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in again.")
