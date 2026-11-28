"""API tests against the fictional demo data, with today frozen at 2026-11-14."""

from conftest import new_youth


def slugs(items):
    return {m["opportunity"]["title"] for m in items}


# ---------- Accounts, consent and privacy ----------

def test_register_login_and_duplicate(client):
    h = new_youth(client)
    assert client.get("/me", headers=h).json()["role"] == "youth"
    res = client.post("/auth/register", json={"email": "SIPHO@example.com", "password": "another-pass"})
    assert res.status_code == 409
    assert client.post("/auth/login", data={"username": "sipho@example.com", "password": "wrong-pass"}).status_code == 401


def test_cannot_register_as_admin(client):
    res = client.post("/auth/register", json={"email": "x@example.com", "password": "a-good-password", "role": "admin"})
    assert res.status_code == 422


def test_profile_needs_consent_first(client):
    res = client.post("/auth/register", json={"email": "nomsa@example.com", "password": "a-good-password"})
    h = {"Authorization": f"Bearer {res.json()['access_token']}"}
    assert client.put("/me/profile", json={"average_pct": 70}, headers=h).status_code == 403
    client.post("/consent", json={"accept": True}, headers=h)
    assert client.put("/me/profile", json={"average_pct": 70}, headers=h).status_code == 200


def test_bad_token_is_rejected(client):
    assert client.get("/me/matches", headers={"Authorization": "Bearer nonsense"}).status_code == 401


def test_export_and_delete_account(client):
    h = new_youth(client)
    client.put("/me/profile", json={"province": "Limpopo"}, headers=h)
    client.post("/me/documents", json={"type": "cv"}, headers=h)
    data = client.get("/me/export", headers=h).json()
    assert data["profile"]["province"] == "Limpopo" and len(data["documents"]) == 1
    assert client.delete("/me", headers=h).status_code == 204
    assert client.get("/me", headers=h).status_code == 401


# ---------- Matching ----------

def test_thandi_matches(client, thandi):
    body = client.get("/me/matches", headers=thandi).json()
    assert slugs(body["qualify"]) == {
        "IT Graduate Programme 2027", "Systems Support Learnership", "Kasi Founders Seed Grant",
        "Mzansi Youth Civic Hackathon", "Township Business Pitch Competition",
        "Data Analysis Basics (6 weeks, online)", "Cloud Careers Workshop",
        "Data Analytics Learnership",  # posted by the demo partner
    }
    # Needs one certificate she doesn't have yet.
    assert {"Cloud Engineering Internship", "Data Analyst Internship"} <= slugs(body["near_misses"])
    # Never shown: closed, blocked scam, and pending review.
    everything = slugs(body["qualify"] + body["check_needed"] + body["near_misses"])
    assert not everything & {"Municipal ICT Graduate Programme", "Data Capturer, start Monday",
                             "Postgraduate ICT Bursary 2027"}
    assert body["summary"] == "You qualify for 8 opportunities. 1 closes within a week."


def test_reasons_and_readiness(client, thandi):
    body = client.get("/me/matches", headers=thandi).json()
    grad = next(m for m in body["qualify"] if m["opportunity"]["title"] == "IT Graduate Programme 2027")
    assert all(r["status"] == "pass" for r in grad["reasons"])
    # 6 rules pass, 2 of 3 documents ready (ID copy is from June): 8 / 9.
    assert grad["readiness_pct"] == 89
    id_doc = next(d for d in grad["documents"] if d["document_type"] == "certified_id_copy")
    assert not id_doc["ready"] and "recertified" in id_doc["reason"]
    # This learnership accepts copies up to 6 months old, so the same ID is fine there.
    learn = next(m for m in body["qualify"] if m["opportunity"]["title"] == "Systems Support Learnership")
    assert all(d["ready"] for d in learn["documents"])


def test_filters(client, thandi):
    body = client.get("/me/matches?type=funding", headers=thandi).json()
    assert slugs(body["qualify"]) == {"Kasi Founders Seed Grant"}
    body = client.get("/me/matches?closes_before=2026-12-01", headers=thandi).json()
    assert slugs(body["qualify"]) == {"IT Graduate Programme 2027", "Mzansi Youth Civic Hackathon",
                                     "Data Analytics Learnership"}


def test_hackathons_courses_and_events(client, thandi):
    body = client.get("/me/matches?type=hackathon", headers=thandi).json()
    [hack] = body["qualify"]
    assert hack["opportunity"]["starts_on"] == "2026-12-11"
    assert hack["opportunity"]["mode"] == "in_person" and hack["opportunity"]["cost_zar"] == 0
    online = client.get("/me/matches?mode=online", headers=thandi).json()
    assert slugs(online["qualify"]) == {"Data Analysis Basics (6 weeks, online)"}
    free = client.get("/me/matches?free_only=true", headers=thandi).json()
    assert "Cloud Careers Workshop" not in slugs(free["qualify"])  # R150 ticket
    # Volunteering in Limpopo: one rule fails, so it's a near miss with the reason.
    vol = next(m for m in body_all(client, thandi)["near_misses"]
               if m["opportunity"]["title"] == "Saturday Maths Tutor Volunteer")
    assert any(r["status"] == "fail" and "Limpopo" in r["reason"] for r in vol["reasons"])


def body_all(client, h):
    return client.get("/me/matches", headers=h).json()


def test_check_needed_when_profile_is_incomplete(client):
    h = new_youth(client)
    client.put("/me/profile", json={"qualification_level": "degree", "field_of_study": "Information Technology"},
               headers=h)
    body = client.get("/me/matches", headers=h).json()
    grad = next(m for m in body["check_needed"] if m["opportunity"]["title"] == "IT Graduate Programme 2027")
    assert "average" in grad["missing_profile_fields"]
    # Only the course has no rule that needs the missing details.
    assert slugs(body["qualify"]) == {"Data Analysis Basics (6 weeks, online)"}


def test_opportunity_detail_hides_unavailable(client, thandi, find_opp):
    body = client.get("/me/matches", headers=thandi).json()
    opp_id = body["qualify"][0]["opportunity"]["id"]
    assert client.get(f"/opportunities/{opp_id}", headers=thandi).json()["result"] == "yes"
    assert client.get(f"/opportunities/{find_opp('quickjobs-scam')}", headers=thandi).status_code == 404


# ---------- Unlock ----------

def test_unlock_ranking_and_it_really_unlocks(client, thandi):
    steps = client.get("/me/unlock", headers=thandi).json()
    # Free before paid when they open the same number of doors (BR-07).
    assert [(s["name"], s["opens"]) for s in steps] == [
        ("Cloud Fundamentals", 2), ("SQL for Data Analysis", 1), ("Data Analytics Basics", 1)]
    assert steps[1]["skills"] == ["sql"] and steps[2]["cost_zar"] == 500
    assert {o["title"] for o in steps[0]["opens_listings"]} == {"Cloud Engineering Internship", "Data Analyst Internship"}
    graph = client.get("/me/unlock/graph", headers=thandi).json()
    assert graph["nodes"][0]["id"] == "you" and len(graph["edges"]) == 7

    profile = client.get("/me/profile", headers=thandi).json()
    profile["certificates"] = ["Cloud Fundamentals"]
    client.put("/me/profile", json=profile, headers=thandi)
    body = client.get("/me/matches", headers=thandi).json()
    assert {"Cloud Engineering Internship", "Data Analyst Internship"} <= slugs(body["qualify"])


# ---------- Saved items and reminders ----------

def test_save_reminders_and_calendar(client, thandi):
    opp_id = client.get("/me/matches", headers=thandi).json()["qualify"][0]["opportunity"]["id"]
    saved = client.post(f"/me/saved/{opp_id}", headers=thandi).json()
    # Closes 2026-11-20; today is 2026-11-14, so the 7-day reminder has passed.
    assert saved["reminder_dates"] == ["2026-11-17", "2026-11-19"]
    ics = client.get(f"/me/saved/{opp_id}/calendar.ics", headers=thandi)
    assert ics.headers["content-type"].startswith("text/calendar")
    assert "DTSTART;VALUE=DATE:20261120" in ics.text
    assert len(client.get("/me/saved", headers=thandi).json()) == 1
    client.delete(f"/me/saved/{opp_id}", headers=thandi)
    assert client.get("/me/saved", headers=thandi).json() == []


# ---------- Scam shield and admin ----------

def test_three_reports_hide_a_listing(client, thandi, admin):
    opp_id = client.get("/me/matches", headers=thandi).json()["qualify"][0]["opportunity"]["id"]
    users = [thandi, new_youth(client, "a@example.com"), new_youth(client, "b@example.com")]
    for i, h in enumerate(users):
        r = client.post(f"/opportunities/{opp_id}/reports", json={"reason": "Asked me for money"}, headers=h).json()
        assert r["hidden"] is (i == 2)
    assert client.post(f"/opportunities/{opp_id}/reports", json={"reason": "again"},
                       headers=thandi).json()["status"] == "already_reported"
    queue = client.get("/admin/review-queue", headers=admin).json()
    item = next(q for q in queue if q["opportunity"]["id"] == opp_id)
    assert item["report_count"] == 3
    assert client.post(f"/admin/listings/{opp_id}/decision", json={"action": "publish"}, headers=admin).status_code == 200


def test_admin_rules(client, thandi, admin, find_opp):
    assert client.get("/admin/review-queue", headers=thandi).status_code == 403
    queue = client.get("/admin/review-queue", headers=admin).json()
    bursary = next(q for q in queue if q["opportunity"]["title"] == "Postgraduate ICT Bursary 2027")
    assert bursary["low_confidence_rules"][0]["field"] == "min_average"
    opp_id = bursary["opportunity"]["id"]
    # Not verified on the official source yet, so it can't be published (BR-09).
    assert client.post(f"/admin/listings/{opp_id}/decision", json={"action": "publish"}, headers=admin).status_code == 422
    # The fee-asking listing can never be published (BR-08).
    assert client.post(f"/admin/listings/{find_opp('quickjobs-scam')}/decision", json={"action": "publish"},
                       headers=admin).status_code == 422
    assert client.post(f"/admin/listings/{opp_id}/decision", json={"action": "block"},
                       headers=admin).json()["id"] == opp_id


# ---------- Thami's knowledge model ----------

def test_it_student_matches_an_ict_rule(client, thandi):
    body = client.get("/me/matches", headers=thandi).json()
    northgate = next(m for m in body["near_misses"] if m["opportunity"]["title"] == "Data Analyst Internship")
    field = next(r for r in northgate["reasons"] if r["field"] == "field_of_study")
    assert field["status"] == "pass" and "counts as ICT" in field["reason"]


def test_area_gives_the_province(client):
    h = new_youth(client)
    client.put("/me/profile", json={"area": "Soweto", "qualification_level": "matric",
                                    "employment_status": "unemployed", "birth_year": 2003}, headers=h)
    body = client.get("/me/matches", headers=h).json()
    learn = next(m for m in body["qualify"] if m["opportunity"]["title"] == "Systems Support Learnership")
    assert any("Gauteng" in r["reason"] and r["status"] == "pass" for r in learn["reasons"])


def test_skill_from_a_certificate_unlocks_a_learnership(client, thandi):
    profile = client.get("/me/profile", headers=thandi).json()
    profile["certificates"] = ["Data Analytics Basics"]  # teaches SQL
    client.put("/me/profile", json=profile, headers=thandi)
    body = client.get("/me/matches", headers=thandi).json()
    assert "Business Intelligence Learnership" in {m["opportunity"]["title"] for m in body["qualify"]}


def test_qualification_is_stored_as_nqf_but_shown_as_a_name(client, thandi):
    assert client.get("/me/profile", headers=thandi).json()["qualification_level"] == "degree"


def test_popia_delete_keeps_only_anonymous_proof(client, session_factory):
    from sqlalchemy import select

    from app.models import ConsentRecord, User

    h = new_youth(client, "lerato@example.com")
    client.put("/me/profile", json={"province": "Gauteng"}, headers=h)
    me = client.get("/me", headers=h).json()
    assert client.delete("/me", headers=h).status_code == 204
    with session_factory() as db:
        user = db.get(User, __import__("uuid").UUID(me["id"]))
        assert user.email is None and user.password_hash is None and user.deleted_at is not None
        consent = db.scalar(select(ConsentRecord).where(ConsentRecord.user_id == user.id))
        assert consent.revoked_at is not None
    assert client.post("/auth/login", data={"username": "lerato@example.com",
                                            "password": "a-good-password"}).status_code == 401


def test_reminders_are_stored_for_the_push_job(client, thandi, session_factory):
    from sqlalchemy import select

    from app.models import Reminder

    opp = client.get("/me/matches?type=learnership", headers=thandi).json()["qualify"][0]["opportunity"]
    client.post(f"/me/saved/{opp['id']}", headers=thandi)
    with session_factory() as db:
        offsets = sorted(r.offset_days for r in db.scalars(select(Reminder)))
    assert offsets == [1, 3, 7]
