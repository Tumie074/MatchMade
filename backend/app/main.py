"""Match Made API.

Run locally (from backend/):  uvicorn app.main:app --reload
Interactive docs:             http://127.0.0.1:8000/docs
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

import os
from pathlib import Path

from fastapi import FastAPI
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
    prepare_database(engine)
    if get_settings().jwt_secret == "dev-only-change-me":
        log.warning("JWT_SECRET is the development default. Set it in .env before any demo.")
    yield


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
