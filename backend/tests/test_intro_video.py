"""The optional introduction video: the young person records it, partners they applied to can watch it."""

from sqlalchemy import update

from app.models import ConsentRecord, IntroVideo, Partner, User
from app.security import hash_password
from conftest import login, new_youth
from test_partner import RECRUITER, listing, overview

WEBM = b"\x1a\x45\xdf\xa3" + b"\x00" * 2000          # starts like a real WebM file
MP4 = b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 2000      # starts like a real MP4 file


def put(client, h, data, ctype="video/webm;codecs=vp8,opus"):
    return client.put("/me/intro-video", headers={**h, "Content-Type": ctype}, content=data)


def thandi_application(client, h):
    body = overview(client, h)
    return next(a for x in body["listings"] for a in x["applicants"] if a["applicant"]["name"] == "Thandi")


def test_record_replace_watch_and_delete(client, thandi):
    assert client.get("/me/intro-video/info", headers=thandi).json() == {
        "exists": False, "size_bytes": None, "content_type": None, "created_at": None}
    res = put(client, thandi, WEBM)
    assert res.status_code == 200, res.text
    assert res.json()["exists"] and res.json()["size_bytes"] == len(WEBM)
    assert res.json()["content_type"] == "video/webm"

    got = client.get("/me/intro-video", headers=thandi)
    assert got.status_code == 200 and got.content == WEBM
    assert got.headers["content-type"].startswith("video/webm")
    assert "no-store" in got.headers["cache-control"]

    assert put(client, thandi, MP4, "video/mp4").json()["content_type"] == "video/mp4"   # replaces it
    assert client.get("/me/intro-video", headers=thandi).content == MP4

    assert client.delete("/me/intro-video", headers=thandi).status_code == 204
    assert client.get("/me/intro-video", headers=thandi).status_code == 404
    assert client.get("/me/intro-video/info", headers=thandi).json()["exists"] is False


def test_only_real_videos_of_a_sensible_size(client, thandi):
    assert put(client, thandi, b"%PDF-1.7 not a video", "application/pdf").status_code == 415
    assert put(client, thandi, b"MZ this is a program", "video/webm").status_code == 422   # lies about its type
    assert put(client, thandi, b"", "video/webm").status_code == 422
    assert put(client, thandi, WEBM[:4] + b"\x00" * (20 * 1024 * 1024), "video/webm").status_code == 413


def test_needs_a_signed_in_young_person_who_consented(client):
    assert client.get("/me/intro-video/info").status_code == 401
    res = client.post("/auth/register", json={"email": "new@example.com", "password": "a-good-password"})
    h = {"Authorization": f"Bearer {res.json()['access_token']}"}
    assert put(client, h, WEBM).status_code == 403            # POPIA: nothing stored before consent


def test_recruiter_sees_it_only_for_their_own_applicants(client, thandi, session_factory):
    recruiter = login(client, *RECRUITER)
    a = thandi_application(client, recruiter)
    assert a["applicant"]["has_video"] is False
    assert client.get(f"/partner/applications/{a['id']}/intro-video", headers=recruiter).status_code == 404

    put(client, thandi, WEBM)
    a = thandi_application(client, recruiter)
    assert a["applicant"]["has_video"] is True
    res = client.get(f"/partner/applications/{a['id']}/intro-video", headers=recruiter)
    assert res.status_code == 200 and res.content == WEBM

    # Other applicants without a video say so
    others = [x for lst in overview(client, recruiter)["listings"] for x in lst["applicants"] if x["id"] != a["id"]]
    assert all(x["applicant"]["has_video"] is False for x in others)

    # Another partner can't watch it, nor can the applicant herself through this route
    with session_factory() as db:
        other = Partner(organisation="Other Org (fictional)")
        db.add(other)
        db.flush()
        db.add(User(email="hr@other.example", password_hash=hash_password("a-good-password"), role="partner",
                    partner_id=other.id))
        db.commit()
    h = login(client, "hr@other.example", "a-good-password")
    assert client.get(f"/partner/applications/{a['id']}/intro-video", headers=h).status_code == 404
    assert client.get(f"/partner/applications/{a['id']}/intro-video", headers=thandi).status_code == 403


def test_withdrawn_consent_hides_the_video(client, thandi, session_factory):
    recruiter = login(client, *RECRUITER)
    put(client, thandi, WEBM)
    a = thandi_application(client, recruiter)
    with session_factory() as db:
        db.execute(update(ConsentRecord).where(ConsentRecord.purpose == "partner_share")
                   .values(revoked_at=ConsentRecord.granted_at))
        db.commit()
    assert client.get(f"/partner/applications/{a['id']}/intro-video", headers=recruiter).status_code == 404


def test_account_deletion_removes_the_video(client, session_factory):
    h = new_youth(client, "lerato@example.com")
    assert put(client, h, WEBM).status_code == 200
    assert client.delete("/me", headers=h).status_code == 204
    with session_factory() as db:
        assert db.query(IntroVideo).count() == 0


def test_data_export_mentions_the_video(client, thandi):
    put(client, thandi, WEBM)
    assert client.get("/me/export", headers=thandi).json()["intro_video"]["exists"] is True
