"""Test setup. Runs on in-memory SQLite by default.

To run the same tests on PostgreSQL with the real migrations (001 + 002):
    TEST_DATABASE_URL=postgresql+psycopg://user:pass@localhost:5432/matchmade_test pytest
The test database's `app` schema is dropped and rebuilt for every test.
"""

import os
from datetime import date

# Tests need an admin; set before the app reads its settings.
os.environ.setdefault("ADMIN_PASSWORD", "test-admin-password")

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import get_settings, today
from app.db import Base, get_db, make_engine, prepare_database
from app.main import app
from app.models import Opportunity
from app.seed import seed

TODAY = date(2026, 11, 14)
THANDI = ("thandi@demo.matchmade.local", "thandi-demo-2026")
PG_URL = os.environ.get("TEST_DATABASE_URL")


def _engine():
    if PG_URL:
        engine = make_engine(PG_URL)
        with engine.begin() as conn:
            conn.execute(text("DROP SCHEMA IF EXISTS app CASCADE"))
        prepare_database(engine)
        return engine
    engine = make_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(engine)
    return engine


@pytest.fixture()
def session_factory():
    engine = _engine()
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    with Session() as db:
        seed(db, today=TODAY)
    yield Session
    engine.dispose()


@pytest.fixture()
def client(session_factory):
    def _db():
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    from app.rate_limit import login_limiter

    login_limiter.reset()  # every test starts with a clean sign-in counter
    app.dependency_overrides[get_db] = _db
    app.dependency_overrides[today] = lambda: TODAY
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture()
def find_opp(session_factory):
    """Look up a demo listing's id by its slug."""
    def find(slug: str) -> str:
        with session_factory() as db:
            return str(db.scalar(select(Opportunity.id).where(Opportunity.slug == slug)))
    return find


def login(client, email, password) -> dict:
    res = client.post("/auth/login", data={"username": email, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


@pytest.fixture()
def thandi(client):
    return login(client, *THANDI)


@pytest.fixture()
def admin(client):
    s = get_settings()
    return login(client, s.admin_email, s.admin_password)


def new_youth(client, email="sipho@example.com") -> dict:
    res = client.post("/auth/register", json={"email": email, "password": "a-good-password"})
    assert res.status_code == 201, res.text
    h = {"Authorization": f"Bearer {res.json()['access_token']}"}
    assert client.post("/consent", json={"accept": True}, headers=h).status_code == 200
    return h
