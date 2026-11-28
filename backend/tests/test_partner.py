"""The recruiter (partner) portal and the applicant side of applications. Today is frozen at 2026-11-14."""

import pytest

from app.models import Partner, User
from app.security import hash_password
from conftest import login, new_youth

RECRUITER = ("recruiter@demo.matchmade.local", "recruiter-demo-2026")
GOOD = "Thank you for applying. We filled the places with candidates who had more data capturing experience."


@pytest.fixture()
def recruiter(client):
    return login(client, *RECRUITER)


def overview(client, h):
    res = client.get("/partner/overview", headers=h)
    assert res.status_code == 200, res.text
    return res.json()


def listing(body, title):
    return next(x for x in body["listings"] if x["title"] == title)


def give_overdue_feedback(client, h):
    for a in [a for x in overview(client, h)["listings"] for a in x["applicants"] if a["overdue"]]:
        res = client.post(f"/partner/applications/{a['id']}/status", headers=h, json={
            "status": "unsuccessful", "feedback": {"reasons": ["Position filled"], "message": GOOD}})
        assert res.status_code == 200, res.text


# ---------- Access ----------

def test_only_partners_get_in(client, thandi, admin):
    assert client.get("/partner/overview", headers=thandi).status_code == 403
    assert client.get("/partner/overview", headers=admin).status_code == 403
    assert client.get("/partner/overview").status_code == 401


def test_partner_account_without_organisation_is_refused(client, session_factory):
    with session_factory() as db:
        db.add(User(email="lost@example.com", password_hash=hash_password("a-good-password"), role="partner"))
        db.commit()
    h = login(client, "lost@example.com", "a-good-password")
    assert client.get("/partner/overview", headers=h).status_code == 403


# ---------- Overview ----------

def test_overview_shows_listings_applicants_and_overdue_feedback(client, recruiter):
    body = overview(client, recruiter)
    assert body["org"] == "Khanyisa Skills Institute (fictional)"
    assert [x["title"] for x in body["listings"]] == [  # closed first, then by closing date
        "Data Capturer Learnership", "Data Analytics Learnership", "ICT Learning Facilitator"]
    closed = listing(body, "Data Capturer Learnership")
    assert closed["closed"] and closed["feedback_due_on"] == "2026-11-09"
    # Thandi applied after agreeing to share; she shows with her first name and area only.
    names = {a["applicant"]["name"]: a for a in closed["applicants"]}
    assert set(names) == {"Thandi", "Sipho", "Ayanda"}
    assert names["Thandi"]["applicant"]["area"] == "Soweto"
    assert names["Thandi"]["match"] == {"met": 4, "total": 4, "readiness": 100}
    assert all(a["overdue"] for a in closed["applicants"])
    assert body["stats"] == {"applicants": 7, "feedback_given": 0, "overdue": 3, "due_days": 7}
    assert body["can_post"] is False
    # Rules come back with ids, so feedback can name the requirement that wasn't met.
    assert all(r["id"] for r in closed["rules"])
    assert body["courses"] and {"id", "name", "provider", "kind"} <= set(body["courses"][0])


def test_pool_counts_are_anonymous(client, recruiter):
    facilitator = listing(overview(client, recruiter), "ICT Learning Facilitator")
    pool = facilitator["pool"]
    assert pool["pool_size"] == 23  # 22 fictional candidates + Thandi
    assert pool["qualified"] >= 2 and pool["by_level"]["intermediate"] >= 2
    assert sum(pool["by_level"].values()) == pool["qualified"]
    assert "Thandi" not in str(pool)


def test_preview_counts_change_with_the_rules(client, recruiter):
    def count(rules):
        res = client.post("/partner/preview", json={"rules": rules}, headers=recruiter)
        assert res.status_code == 200, res.text
        return res.json()

    everyone = count([])
    assert everyone["qualified"] == everyone["pool_size"] == 23
    gauteng = count([{"field": "location", "operator": "in", "value": ["Gauteng"]}])
    senior = count([{"field": "location", "operator": "in", "value": ["Gauteng"]},
                    {"field": "min_experience_months", "operator": "gte", "value": 36}])
    assert everyone["qualified"] > gauteng["qualified"] > senior["qualified"] > 0
    assert senior["by_level"]["graduate"] == 0


@pytest.mark.parametrize("rule, message", [
    ({"field": "field_of_study", "operator": "in", "value": ["Astrology"]}, "Unknown field of study"),
    ({"field": "location", "operator": "in", "value": ["Atlantis"]}, "province"),
    ({"field": "skill", "operator": "has", "value": "juggling"}, "Unknown skill"),
    ({"field": "min_average", "operator": "gte", "value": 140}, "0 to 100"),
    ({"field": "qualification", "operator": "lte", "value": "degree"}, "gte"),
])
def test_bad_rules_are_refused_not_guessed(client, recruiter, rule, message):
    res = client.post("/partner/preview", json={"rules": [rule]}, headers=recruiter)
    assert res.status_code == 422 and message in res.json()["detail"]


# ---------- Feedback, interviews and offers ----------

def test_feedback_is_required_to_close_an_application(client, recruiter, thandi):
    closed = listing(overview(client, recruiter), "Data Capturer Learnership")
    mine = next(a for a in closed["applicants"] if a["applicant"]["name"] == "Thandi")
    url = f"/partner/applications/{mine['id']}/status"
    assert client.post(url, headers=recruiter, json={"status": "unsuccessful"}).status_code == 422
    short = client.post(url, headers=recruiter, json={
        "status": "unsuccessful", "feedback": {"reasons": ["Position filled"], "message": "No."}})
    assert short.status_code == 422 and "40 characters" in short.json()["detail"]
    no_reason = client.post(url, headers=recruiter, json={"status": "unsuccessful", "feedback": {"message": GOOD}})
    assert no_reason.status_code == 422
    res = client.post(url, headers=recruiter, json={"status": "unsuccessful", "feedback": {
        "reasons": ["Position filled"], "message": GOOD,
        "next_step": {"id": "x", "name": "SQL for Data Analysis", "provider": "Lesedi"}}})
    assert res.status_code == 200
    assert res.json()["feedback"]["given_by"] == "Khanyisa Skills Institute (fictional)"
    assert res.json()["overdue"] is False
    # Closed: no more changes.
    assert client.post(url, headers=recruiter, json={"status": "shortlisted"}).status_code == 409
    # Thandi sees it in Applied.
    [app] = client.get("/me/applications", headers=thandi).json()
    assert app["status"] == "unsuccessful" and app["feedback"]["message"] == GOOD and app["partner"] is True
    assert app["feedback"]["next_step"]["name"] == "SQL for Data Analysis"


def test_interview_needs_a_real_meeting_link_or_an_address(client, recruiter):
    body = overview(client, recruiter)
    a = listing(body, "ICT Learning Facilitator")["applicants"][0]
    url = f"/partner/applications/{a['id']}/status"
    iv = {"date": "2026-11-20", "time": "10:00", "duration": 30, "mode": "teams", "link": "https://evil.example/x"}
    assert client.post(url, headers=recruiter, json={"status": "interview", "interview": iv}).status_code == 422
    past = {**iv, "date": "2026-11-01", "link": "https://teams.microsoft.com/l/meetup-join/abc"}
    assert client.post(url, headers=recruiter, json={"status": "interview", "interview": past}).status_code == 422
    nowhere = {"date": "2026-11-20", "time": "10:00", "mode": "in_person", "place": " "}
    assert client.post(url, headers=recruiter, json={"status": "interview", "interview": nowhere}).status_code == 422
    ok = {**iv, "link": "https://teams.microsoft.com/l/meetup-join/abc"}
    res = client.post(url, headers=recruiter, json={"status": "interview", "interview": ok})
    assert res.status_code == 200, res.text
    out = res.json()
    assert out["status"] == "interview" and out["interview"]["place"] == "Microsoft Teams"
    assert out["history"] == ["submitted", "interview"]
    offer = client.post(url, headers=recruiter, json={"status": "successful", "feedback": {
        "message": "Congratulations! We'd like to offer you the role. Please reply to confirm your start date."}})
    assert offer.status_code == 200 and offer.json()["feedback"]["reasons"] == ["Offer made"]


def test_partner_cannot_touch_another_partners_applications(client, recruiter, session_factory):
    with session_factory() as db:
        other = Partner(organisation="Other Org (fictional)")
        db.add(other)
        db.flush()
        db.add(User(email="hr@other.example", password_hash=hash_password("a-good-password"), role="partner",
                    partner_id=other.id))
        db.commit()
    h = login(client, "hr@other.example", "a-good-password")
    assert overview(client, h)["listings"] == []
    a = listing(overview(client, recruiter), "ICT Learning Facilitator")["applicants"][0]
    res = client.post(f"/partner/applications/{a['id']}/status", headers=h, json={"status": "shortlisted"})
    assert res.status_code == 404


# ---------- Posting ----------

ROLE = {
    "title": "Junior Data Engineer", "type": "job", "level": "junior", "closes_on": "2026-12-10",
    "pay": "R25 000 / month",
    "rules": [{"field": "field_of_study", "operator": "in", "value": ["Computer Science"]},
              {"field": "qualification", "operator": "gte", "value": "degree"},
              {"field": "min_experience_months", "operator": "gte", "value": 12},
              {"field": "location", "operator": "in", "value": ["Gauteng"]},
              {"field": "skill", "operator": "has", "value": "python"}],
}


def test_overdue_feedback_blocks_posting_until_it_is_given(client, recruiter):
    res = client.post("/partner/listings", json=ROLE, headers=recruiter)
    assert res.status_code == 409 and "3 overdue applicants" in res.json()["detail"]
    give_overdue_feedback(client, recruiter)
    assert overview(client, recruiter)["can_post"] is True
    res = client.post("/partner/listings", json=ROLE, headers=recruiter)
    assert res.status_code == 201, res.text
    assert res.json()["pool"]["qualified"] >= 1
    body = overview(client, recruiter)
    new = listing(body, "Junior Data Engineer")
    assert new["level"] == "junior" and new["closed"] is False and new["applicants"] == []


def test_posted_role_is_live_for_people_who_qualify(client, recruiter):
    give_overdue_feedback(client, recruiter)
    opp_id = client.post("/partner/listings", json=ROLE, headers=recruiter).json()["id"]
    # Lwazi-like candidates can't sign in, so register someone who qualifies.
    h = new_youth(client, "musa@example.com")
    client.put("/me/profile", headers=h, json={
        "display_name": "Musa", "qualification_level": "degree", "field_of_study": "Computer Science",
        "province": "Gauteng", "area": "Ekurhuleni", "experience_months": 24, "skills": ["python"],
        "employment_status": "employed", "birth_year": 1999})
    matches = client.get("/me/matches", headers=h).json()
    m = next(x for x in matches["qualify"] if x["opportunity"]["id"] == opp_id)
    assert m["opportunity"]["partner_id"] and m["opportunity"]["pay"] == "R25 000 / month"
    exp = next(r for r in m["reasons"] if r["field"] == "min_experience_months")
    assert exp["kind"] == "EXPERIENCE" and exp["label"] == "1 year+ work experience" and exp["user_value"] == "2 years"
    detail = client.get(f"/opportunities/{opp_id}", headers=h).json()
    assert "Khanyisa Skills Institute" in detail["advert_text"]
    assert detail["feedback_stats"]["due_days"] == 7 and detail["application"] is None


def test_fee_asking_adverts_and_past_dates_are_refused(client, recruiter):
    give_overdue_feedback(client, recruiter)
    fee = {**ROLE, "advert_text": "Great role. Successful applicants pay a once-off R500 admin fee."}
    res = client.post("/partner/listings", json=fee, headers=recruiter)
    assert res.status_code == 422 and "pay" in res.json()["detail"]
    past = {**ROLE, "closes_on": "2026-11-01"}
    assert client.post("/partner/listings", json=past, headers=recruiter).status_code == 422
    assert client.post("/partner/listings", json={**ROLE, "rules": []}, headers=recruiter).status_code == 422


def test_invite_records_the_qualified_count(client, recruiter):
    body = overview(client, recruiter)
    open_one = listing(body, "Data Analytics Learnership")
    res = client.post(f"/partner/listings/{open_one['id']}/invite", headers=recruiter)
    assert res.status_code == 200 and res.json()["invited"] == open_one["pool"]["qualified"]
    assert listing(overview(client, recruiter), "Data Analytics Learnership")["invited"] == res.json()["invited"]
    closed = listing(body, "Data Capturer Learnership")
    assert client.post(f"/partner/listings/{closed['id']}/invite", headers=recruiter).status_code == 409


# ---------- The applicant side ----------

def test_applying_to_a_partner_listing_needs_consent_first(client, recruiter, thandi, find_opp):
    opp = find_opp("khanyisa-data-analytics")
    res = client.post(f"/me/applications/{opp}", headers=thandi)
    assert res.status_code == 409 and "Share your profile" in res.json()["detail"]
    client.post("/consent", json={"consent_type": "partner_share", "opportunity_id": opp}, headers=thandi)
    res = client.post(f"/me/applications/{opp}", headers=thandi)
    assert res.status_code == 201, res.text
    mine = res.json()
    assert mine["partner"] is True and mine["feedback_due_on"] == "2026-12-03" and mine["status"] == "submitted"
    assert client.post(f"/me/applications/{opp}", headers=thandi).status_code == 409
    assert client.get(f"/opportunities/{opp}", headers=thandi).json()["application"]["id"] == mine["id"]
    applicants = listing(overview(client, recruiter), "Data Analytics Learnership")["applicants"]
    assert "Thandi" in {a["applicant"]["name"] for a in applicants}


def test_tracking_a_non_partner_listing_needs_no_consent(client, thandi, find_opp):
    opp = find_opp("lumo-grad-2027")
    res = client.post(f"/me/applications/{opp}", headers=thandi)
    assert res.status_code == 201 and res.json()["partner"] is False and res.json()["feedback_due_on"] is None


def test_closed_listings_cannot_be_applied_to(client, thandi, find_opp):
    assert client.post(f"/me/applications/{find_opp('khanyisa-data-capture')}", headers=thandi).status_code == 404


def test_deleting_an_account_removes_applications_partners_could_see(client, recruiter, find_opp):
    h = new_youth(client, "zola@example.com")
    client.put("/me/profile", json={"display_name": "Zola", "area": "Soweto"}, headers=h)
    opp = find_opp("khanyisa-data-analytics")
    client.post("/consent", json={"consent_type": "partner_share", "opportunity_id": opp}, headers=h)
    assert client.post(f"/me/applications/{opp}", headers=h).status_code == 201
    assert client.get("/me/export", headers=h).json()["applications"][0]["shared_name"] == "Zola"
    names = lambda: {a["applicant"]["name"]  # noqa: E731
                     for a in listing(overview(client, recruiter), "Data Analytics Learnership")["applicants"]}
    assert "Zola" in names()
    assert client.delete("/me", headers=h).status_code == 204
    assert "Zola" not in names()
