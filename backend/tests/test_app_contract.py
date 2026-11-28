"""What the youth app (frontend/) relies on: if one of these breaks, a screen breaks."""

from conftest import THANDI, new_youth


def test_json_sign_in_and_logout(client):
    r = client.post("/auth/login", json={"email": THANDI[0], "password": THANDI[1]})
    assert r.status_code == 200 and r.json()["role"] == "youth"
    assert client.post("/auth/login", json={"email": THANDI[0], "password": "nope-nope"}).status_code == 401
    assert client.post("/auth/logout").status_code == 204
    assert client.post("/auth/refresh").status_code == 401


def test_consent_list_and_partner_share(client, thandi):
    consents = client.get("/consent", headers=thandi).json()
    # The demo seed has Thandi sharing her profile with the partner she applied to.
    assert [c["consent_type"] for c in consents] == ["popia", "partner_share"]
    opp = client.get("/me/matches", headers=thandi).json()["qualify"][0]["opportunity"]
    client.post("/consent", json={"consent_type": "partner_share", "opportunity_id": opp["id"]}, headers=thandi)
    shared = [c for c in client.get("/consent", headers=thandi).json() if c["consent_type"] == "partner_share"]
    assert opp["id"] in {c["opportunity_id"] for c in shared}


def test_profile_extra_fields_and_partial_save(client, thandi):
    client.put("/me/profile", json={"goals": ["cloud_engineer"], "skills": ["python"]}, headers=thandi)
    p = client.get("/me/profile", headers=thandi).json()
    assert p["goals"] == ["cloud_engineer"] and p["skills"] == ["python"]
    assert p["display_name"] == "Thandi" and p["field_of_study"] == "Information Technology"  # kept
    client.post("/me/certificates", json={"name": "SQL for Data Analysis"}, headers=thandi)
    assert client.get("/me/profile", headers=thandi).json()["certificate_skills"] == ["sql"]


def test_new_user_has_no_profile_yet(client):
    h = new_youth(client)
    assert client.get("/me/profile", headers=h).status_code == 404


def test_rule_explanations_and_document_status(client, thandi):
    body = client.get("/me/matches", headers=thandi).json()
    northgate = next(m for m in body["near_misses"] if m["opportunity"]["title"] == "Data Analyst Internship")
    field = next(r for r in northgate["reasons"] if r["kind"] == "FIELD")
    assert field["evidence"] == ["Your Information Technology", "part of ICT", "this advert asks for ICT"]
    assert field["badge"] == "ICT/Mathematics & Statistics" and field["rule_id"]
    skill = next(r for r in northgate["reasons"] if r["kind"] == "SKILL")
    assert skill["status"] == "fail" and skill["label"] == "Skill: Cloud fundamentals"
    grad = next(m for m in body["qualify"] if m["opportunity"]["title"] == "IT Graduate Programme 2027")
    doc = next(d for d in grad["documents"] if d["document_type"] == "certified_id_copy")
    assert doc["status"] == "expired" and doc["max_age_days"] == 90 and doc["days_left"] < 0


def test_detail_has_the_advert_and_report_state(client, thandi):
    opp = client.get("/me/matches", headers=thandi).json()["qualify"][0]["opportunity"]
    d = client.get(f"/opportunities/{opp['id']}", headers=thandi).json()
    assert d["advert_text"].startswith(opp["organisation"]) and d["reported"] is False
    client.post(f"/opportunities/{opp['id']}/reports", json={"reason": "fake"}, headers=thandi)
    assert client.get(f"/opportunities/{opp['id']}", headers=thandi).json()["reported"] is True


def test_notification_preferences(client, thandi):
    prefs = client.get("/me/notification-preferences", headers=thandi).json()
    assert [p["channel"] for p in prefs] == ["push", "email", "ics"] and prefs[0]["offsets_days"] == [7, 3, 1]
    prefs[0]["offsets_days"] = [3]
    prefs[1]["enabled"] = False
    out = client.put("/me/notification-preferences", json=prefs, headers=thandi).json()
    assert out[0]["offsets_days"] == [3] and out[1]["enabled"] is False


def test_admin_queue_fields_and_decisions(client, admin, find_opp):
    queue = client.get("/admin/review-queue", headers=admin).json()
    scam = next(q for q in queue if q["opportunity"]["title"] == "Data Capturer, start Monday")
    assert scam["scam_flags"] and "admin fee" in scam["advert_text"]
    bursary = next(q for q in queue if q["opportunity"]["title"] == "Postgraduate ICT Bursary 2027")
    assert len(bursary["rules"]) == 2 and bursary["received"]
    client.post(f"/admin/listings/{find_opp('quickjobs-scam')}/decision", json={"action": "block"}, headers=admin)
    queue = client.get("/admin/review-queue", headers=admin).json()
    assert all(q["opportunity"]["title"] != "Data Capturer, start Monday" for q in queue)
    client.post(f"/admin/listings/{bursary['opportunity']['id']}/decision", json={"action": "edit"}, headers=admin)
    decisions = client.get("/admin/decisions", headers=admin).json()
    assert [d["decision"] for d in decisions[:2]] == ["edit", "block"]
