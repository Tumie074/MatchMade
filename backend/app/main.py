"""Match Made API.

Run locally (from backend/):  uvicorn app.main:app --reload
Interactive docs:             http://127.0.0.1:8000/docs
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import models  # noqa: F401  (registers the tables)
from .config import get_settings
from .db import Base, engine
from .routers import admin, auth, me, opportunities

log = logging.getLogger("matchmade")


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Hackathon setup: create tables on start. Move to Alembic migrations once the schema settles.
    Base.metadata.create_all(engine)
    if get_settings().jwt_secret == "dev-only-change-me":
        log.warning("JWT_SECRET is the development default. Set it in .env before any demo.")
    yield


app = FastAPI(
    title="Match Made API",
    description="Shows young South Africans only the opportunities they qualify for, "
                "with the reason for every rule, and the one step that opens the next.",
    version="0.2.0",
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


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    return {"status": "ok"}
