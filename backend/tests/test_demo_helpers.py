"""The Unlock button endpoint, the login rate limit and the demo reset."""

import os
import subprocess
import sys
from pathlib import Path

from conftest import THANDI


def titles(items):
    return {m["opportunity"]["title"] for m in items}


# ---------- POST /me/certificates: the "I've done this" button ----------

def test_ive_done_this_unlocks_in_one_call(client, thandi):
    res = client.post("/me/certificates", json={"name": "cloud fundamentals"}, headers=thandi)
    assert res.status_code == 200
    body = res.json()
    assert {"Cloud Engineering Internship", "Data Analyst Internship"} <= titles(body["qualify"])
    assert body["summary"].startswith("You qualify for 10 ")
    # Uses DEMO_TODAY, so the graduate programme (closes 20 Nov) is still there.
    assert "IT Graduate Programme 2027" in titles(body["qualify"])
    # Stored with the official spelling, only once.
    client.post("/me/certificates", json={"name": "Cloud  Fundamentals"}, headers=thandi)
    assert client.get("/me/profile", headers=thandi).json()["certificates"] == ["Cloud Fundamentals"]


def test_undo_certificate(client, thandi):
    client.post("/me/certificates", json={"name": "Cloud Fundamentals"}, headers=thandi)
    body = client.delete("/me/certificates/Cloud Fundamentals", headers=thandi).json()
    assert "Cloud Engineering Internship" not in titles(body["qualify"])
    assert body["summary"].startswith("You qualify for 8 ")


def test_certificate_needs_sign_in(client):
    assert client.post("/me/certificates", json={"name": "Cloud Fundamentals"}).status_code == 401


# ---------- Rate limit ----------

def test_eleventh_quick_sign_in_attempt_is_blocked(client):
    for _ in range(10):
        r = client.post("/auth/login", data={"username": THANDI[0], "password": "wrong-password"})
        assert r.status_code == 401
    r = client.post("/auth/login", data={"username": THANDI[0], "password": THANDI[1]})
    assert r.status_code == 429 and "wait a minute" in r.json()["detail"]
    assert int(r.headers["Retry-After"]) > 0


# ---------- Demo reset ----------

def test_seed_reset_puts_the_demo_back(tmp_path: Path):
    backend = Path(__file__).resolve().parents[1]
    env = {**os.environ, "DATABASE_URL": f"sqlite:///{tmp_path / 'demo.db'}", "ADMIN_PASSWORD": "x-admin-pass"}
    run = lambda *args: subprocess.run([sys.executable, "-m", "app.seed", *args], cwd=backend, env=env,
                                       capture_output=True, text=True, check=True)
    run()
    import sqlite3

    con = sqlite3.connect(tmp_path / "demo.db")
    con.execute("UPDATE profiles SET certificates = '[\"Cloud Fundamentals\"]'")
    con.commit()
    out = run("--reset", "--yes")
    assert "Database wiped." in out.stdout
    assert con.execute("SELECT certificates FROM profiles").fetchone()[0] == "[]"
    con.close()


def test_demo_admin_can_open_review_queue(client):
    r = client.post("/auth/login", json={"email": "admin@demo.matchmade.local", "password": "admin-demo-2026"})
    assert r.status_code == 200
    q = client.get("/admin/review-queue", headers={"Authorization": f"Bearer {r.json()['access_token']}"})
    assert q.status_code == 200
