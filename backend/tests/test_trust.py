"""Are listings legit? Organisations are verified before their listings skip review; young people see
exactly what was checked. Also: the profile photo is shared only like the introduction video."""

from app.models import Partner, User
from app.security import hash_password
from conftest import login
from test_partner import RECRUITER, overview

ROLE = {"title": "Junior Support Technician", "type": "job", "level": "graduate", "closes_on": "2026-12-20",
        "rules": [{"field": "qualification", "operator": "gte", "value": "diploma"}]}
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 300


def new_partner(client, session_factory, email="hr@newco.example"):
    with session_factory() as db:
        p = Partner(organisation="NewCo (fictional)", contact_email=email)
        db.add(p)
        db.flush()
        db.add(User(email=email, password_hash=hash_password("a-good-password"), role="partner", partner_id=p.id))
        db.commit()
        pid = p.id
    return pid, login(client, email, "a-good-password")


def test_unverified_organisation_waits_for_review(client, session_factory, admin):
    pid, h = new_partner(client, session_factory)
    body = overview(client, h)
    assert body["verified"] is False and body["organisation"]["registration_number"] is None
    res = client.post("/partner/listings", headers=h, json=ROLE)
    assert res.status_code == 201, res.text
    assert res.json()["status"] == "pending"                       # not live yet
    q = client.get("/admin/review-queue", headers=admin).json()
    item = next(i for i in q if i["opportunity"]["id"] == res.json()["id"])
    assert any("isn't verified yet" in r for r in item["reasons"])
    orgs = client.get("/admin/organisations", headers=admin).json()
    assert orgs[0]["organisation"] == "NewCo (fictional)" and orgs[0]["pending_listings"] == 1   # unverified first


def test_verified_organisation_goes_live_and_young_people_see_why(client, session_factory, admin, thandi):
    pid, h = new_partner(client, session_factory, "talent@newco.example")
    sent = client.put("/partner/organisation", headers=h,
                      json={"registration_number": "2021/654321/07", "website": "https://newco.example"})
    assert sent.status_code == 200 and sent.json()["email_matches_website"] is True
    assert client.put("/partner/organisation", headers=h,
                      json={"registration_number": "12345", "website": "https://newco.example"}).status_code == 422
    v = client.post(f"/admin/organisations/{pid}/verify", headers=admin,
                    json={"registration_number": "2021/654321/07", "website": "https://newco.example",
                          "notes": "Active on CIPC BizPortal; website and phone confirmed."})
    assert v.status_code == 200 and v.json()["verified_at"]
    res = client.post("/partner/listings", headers=h, json=ROLE)
    assert res.json()["status"] == "live"
    trust = client.get(f"/opportunities/{res.json()['id']}", headers=thandi).json()["trust"]
    assert any("2021/654321/07" in t for t in trust)
    assert any("application fees" in t for t in trust)
    # Changing the registration details sends the organisation back for review
    client.put("/partner/organisation", headers=h, json={"registration_number": "2021/111111/07", "website": "https://newco.example"})
    assert overview(client, h)["verified"] is False
    assert client.post("/partner/listings", headers=h, json={**ROLE, "title": "Second role"}).json()["status"] == "pending"


def test_only_admins_verify(client, session_factory):
    pid, h = new_partner(client, session_factory)
    body = {"registration_number": "2021/654321/07", "website": "https://newco.example"}
    assert client.post(f"/admin/organisations/{pid}/verify", headers=h, json=body).status_code == 403


def test_demo_partner_is_verified(client):
    assert overview(client, login(client, *RECRUITER))["verified"] is True


def test_pasted_adverts_show_their_checks(client, thandi):
    body = client.get("/me/matches", headers=thandi).json()
    first = next(iter(v for v in body.values() if isinstance(v, list) and v))[0]
    detail = client.get(f"/opportunities/{first['opportunity']['id']}", headers=thandi).json()
    assert detail["trust"] and any("report" in t for t in detail["trust"])


# ---------- Profile photo ----------

def test_photo_add_show_share_and_delete(client, thandi):
    h = {**thandi, "Content-Type": "image/jpeg"}
    assert client.get("/me/photo/info", headers=thandi).json()["exists"] is False
    assert client.put("/me/photo", headers=h, content=JPEG).json()["exists"] is True
    assert client.get("/me/photo", headers=thandi).content == JPEG
    assert client.put("/me/photo", headers={**thandi, "Content-Type": "image/png"}, content=JPEG).status_code == 422
    assert client.put("/me/photo", headers={**thandi, "Content-Type": "image/gif"}, content=JPEG).status_code == 415
    assert client.put("/me/photo", headers=h, content=JPEG[:4] + b"\x00" * (2 * 1024 * 1024)).status_code == 413

    recruiter = login(client, *RECRUITER)
    a = next(a for x in overview(client, recruiter)["listings"] for a in x["applicants"] if a["applicant"]["name"] == "Thandi")
    assert a["applicant"]["has_photo"] is True
    assert client.get(f"/partner/applications/{a['id']}/photo", headers=recruiter).content == JPEG

    assert client.delete("/me/photo", headers=thandi).status_code == 204
    assert client.get(f"/partner/applications/{a['id']}/photo", headers=recruiter).status_code == 404
