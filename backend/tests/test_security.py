"""Security: Sign in with Google, encryption at rest, security headers, production safety checks."""

import base64
import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa

from app import crypto, security
from app.config import get_settings
from app.main import check_production_settings
from app.models import IntroVideo, ProfilePhoto, User
from conftest import new_youth

CLIENT_ID = "test-client.apps.googleusercontent.com"
KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 500
WEBM = b"\x1a\x45\xdf\xa3" + b"\x00" * 500


class FakeKeys:
    def get_signing_key_from_jwt(self, _token):
        return type("K", (), {"key": KEY.public_key()})()


@pytest.fixture()
def google(monkeypatch):
    monkeypatch.setattr(get_settings(), "google_client_id", CLIENT_ID)
    monkeypatch.setattr(security, "google_keys", lambda: FakeKeys())


def token(key=KEY, **over):
    now = int(time.time())
    claims = {"iss": "https://accounts.google.com", "aud": CLIENT_ID, "sub": "google-123", "email": "Zola@Gmail.com",
              "email_verified": True, "iat": now, "exp": now + 600, "name": "Zola"}
    claims.update(over)
    return jwt.encode(claims, key, algorithm="RS256", headers={"kid": "k1"})


# ---------- Sign in with Google ----------

def test_google_is_off_until_configured(client):
    assert client.get("/auth/providers").json() == {"google_client_id": None}
    assert client.post("/auth/google", json={"credential": token()}).status_code == 503


def test_google_sign_in_creates_then_reuses_a_youth_account(client, google, session_factory):
    assert client.get("/auth/providers").json() == {"google_client_id": CLIENT_ID}
    first = client.post("/auth/google", json={"credential": token()})
    assert first.status_code == 200, first.text
    assert first.json()["role"] == "youth"
    h = {"Authorization": f"Bearer {first.json()['access_token']}"}
    me = client.get("/me", headers=h).json()
    assert me["email"] == "zola@gmail.com"
    # Still has to give POPIA consent before any profile data is stored
    assert client.put("/me/photo", headers={**h, "Content-Type": "image/jpeg"}, content=JPEG).status_code == 403
    again = client.post("/auth/google", json={"credential": token()})
    assert again.status_code == 200
    with session_factory() as db:
        assert db.query(User).filter(User.google_sub == "google-123").count() == 1


@pytest.mark.parametrize("bad", [
    {"aud": "someone-elses-app"},                 # issued for another app
    {"iss": "https://evil.example"},              # not Google
    {"exp": int(time.time()) - 3600},             # expired
    {"email_verified": False},                    # Google hasn't verified the email
])
def test_google_tokens_are_checked(client, google, bad):
    assert client.post("/auth/google", json={"credential": token(**bad)}).status_code == 401


def test_google_token_signed_by_someone_else_is_refused(client, google):
    assert client.post("/auth/google", json={"credential": token(key=OTHER_KEY)}).status_code == 401


def test_google_links_an_existing_youth_account_but_never_staff(client, google, session_factory):
    new_youth(client, "zola@gmail.com")
    res = client.post("/auth/google", json={"credential": token()})
    assert res.status_code == 200
    with session_factory() as db:
        assert db.query(User).filter(User.email == "zola@gmail.com").one().google_sub == "google-123"
    staff = token(sub="google-999", email="admin@demo.matchmade.local")
    assert client.post("/auth/google", json={"credential": staff}).status_code == 403


# ---------- Encryption at rest ----------

def test_photos_and_videos_are_encrypted_in_the_database(client, thandi, session_factory):
    client.put("/me/photo", headers={**thandi, "Content-Type": "image/jpeg"}, content=JPEG)
    client.put("/me/intro-video", headers={**thandi, "Content-Type": "video/webm"}, content=WEBM)
    with session_factory() as db:
        for row in (db.query(ProfilePhoto).one(), db.query(IntroVideo).one()):
            stored = bytes(row.data)
            assert stored.startswith(b"MME1") and JPEG[:4] not in stored[:20] and WEBM[:4] not in stored[:20]
    assert client.get("/me/photo", headers=thandi).content == JPEG          # decrypted for the owner
    assert client.get("/me/intro-video", headers=thandi).content == WEBM


def test_encryption_is_authenticated_and_uses_a_fresh_nonce():
    a, b = crypto.encrypt(b"secret"), crypto.encrypt(b"secret")
    assert a != b                                   # random nonce per file
    assert crypto.decrypt(a) == b"secret"
    tampered = a[:-1] + bytes([a[-1] ^ 1])
    with pytest.raises(Exception):
        crypto.decrypt(tampered)                    # a changed file is refused, never decrypted to garbage
    assert crypto.decrypt(b"plain old bytes") == b"plain old bytes"   # files saved before encryption


def test_a_real_key_can_be_configured(monkeypatch):
    key = base64.urlsafe_b64encode(b"k" * 32).decode()
    monkeypatch.setattr(get_settings(), "data_encryption_key", key)
    assert crypto.decrypt(crypto.encrypt(b"x")) == b"x"
    monkeypatch.setattr(get_settings(), "data_encryption_key", base64.urlsafe_b64encode(b"short").decode())
    with pytest.raises(ValueError):
        crypto.encrypt(b"x")


# ---------- Headers and production checks ----------

def test_security_headers(client):
    h = client.get("/health").headers
    assert h["x-content-type-options"] == "nosniff"
    assert h["x-frame-options"] == "DENY"
    assert "strict-transport-security" not in h                       # plain http in tests
    assert "max-age" in client.get("/health", headers={"X-Forwarded-Proto": "https"}).headers["strict-transport-security"]


def test_production_refuses_development_secrets(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "environment", "production")
    monkeypatch.setattr(s, "jwt_secret", "dev-only-change-me")
    monkeypatch.setattr(s, "data_encryption_key", "")
    with pytest.raises(RuntimeError, match="JWT_SECRET"):
        check_production_settings()
    monkeypatch.setattr(s, "jwt_secret", "x" * 40)
    monkeypatch.setattr(s, "data_encryption_key", base64.urlsafe_b64encode(b"k" * 32).decode())
    check_production_settings()   # all set: starts fine


def test_passwords_are_hashed_never_stored(client, session_factory):
    new_youth(client, "hash@example.com")
    with session_factory() as db:
        stored = db.query(User).filter(User.email == "hash@example.com").one().password_hash
    assert stored.startswith("$2") and "a-good-password" not in stored   # bcrypt
