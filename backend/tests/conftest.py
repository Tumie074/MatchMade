from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import get_settings, today
from app.db import Base, get_db, make_engine
from app.main import app
from app.seed import seed

TODAY = date(2026, 11, 14)
THANDI = ("thandi@demo.matchmade.local", "thandi-demo-2026")


@pytest.fixture()
def client():
    engine = make_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    with Session() as db:
        seed(db)

    def _db():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _db
    app.dependency_overrides[today] = lambda: TODAY
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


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
