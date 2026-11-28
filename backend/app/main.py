"""Match Made API.

Run locally (from backend/):  uvicorn app.main:app --reload
Interactive docs:             http://127.0.0.1:8000/docs
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

import os
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles

from .config import get_settings
from .db import engine, prepare_database
from .routers import admin, auth, me, opportunities, partner

log = logging.getLogger("matchmade")


@asynccontextmanager
async def lifespan(_: FastAPI):
    # PostgreSQL: apply database/postgres migrations. SQLite: create the tables from the models.
    check_production_settings()
    prepare_database(engine)
    if get_settings().jwt_secret == "dev-only-change-me":
        log.warning("JWT_SECRET is the development default. Set it in .env before any demo.")
    yield


def check_production_settings() -> None:
    """In production, refuse to start with development secrets (see docs/SECURITY.md)."""
    s = get_settings()
    if s.environment.lower() != "production":
        return
    problems = []
    if s.jwt_secret == "dev-only-change-me" or len(s.jwt_secret) < 32:
        problems.append("JWT_SECRET must be a random value of at least 32 characters")
    if not s.data_encryption_key:
        problems.append("DATA_ENCRYPTION_KEY must be set (encryption at rest for photos and videos)")
    if problems:
        raise RuntimeError("Refusing to start in production: " + "; ".join(problems) + ".")


app = FastAPI(
    title="Match Made API",
    description="Shows young South Africans only the opportunities they qualify for, "
                "with the reason for every rule, and the one step that opens the next.",
    version="0.3.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)

# Security headers on every response. HSTS only over HTTPS (browsers ignore it on http://).
CSP = ("default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; "
       "frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/; "
       "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; img-src 'self' data: blob:; "
       "media-src 'self' blob:; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'")


@app.middleware("http")
async def security_headers(request: Request, call_next):
    res = await call_next(request)
    h = res.headers
    h.setdefault("X-Content-Type-Options", "nosniff")
    h.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    h.setdefault("X-Frame-Options", "DENY")
    h.setdefault("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()")
    h.setdefault("Cross-Origin-Opener-Policy", "same-origin-allow-popups")  # Google sign-in uses a popup
    if request.url.path.startswith("/app"):
        h.setdefault("Content-Security-Policy", CSP)
    if request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https":
        h.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    return res


app.include_router(auth.router)
app.include_router(me.router)
app.include_router(opportunities.router)
app.include_router(admin.router)
app.include_router(partner.router)


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    return {"status": "ok"}


# The youth app (frontend/, built with `npm run build`) is served at /app, so the whole demo
# runs from one address: http://127.0.0.1:8000/app/
FRONTEND_DIST = Path(os.environ.get("FRONTEND_DIST", Path(__file__).resolve().parents[2] / "frontend" / "dist"))
if (FRONTEND_DIST / "index.html").exists():
    app.mount("/app", StaticFiles(directory=FRONTEND_DIST, html=True), name="app")

    @app.get("/", include_in_schema=False)
    def root() -> RedirectResponse:
        return RedirectResponse("/app/")
