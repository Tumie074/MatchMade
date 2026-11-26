"""The AI advert reader, tested with a fake model so tests never need Ollama running."""

import json

from app.extraction import AdvertExtraction, detect_fee, get_llm, to_rules
from app.main import app

ADVERT = """Siyakha Tech (fictional) Junior Data Graduate Programme 2027, Johannesburg, Gauteng.
Open to unemployed graduates in IT or Computer Science with an average of 60% or above,
aged 18 to 30. Attach your CV and a certified ID copy. Closing date: 15 December 2026."""

FORM = {
    "title": "Junior Data Graduate Programme 2027", "organisation": "Siyakha Tech (fictional)",
    "type": "graduate_programme", "closes_on": "2026-12-15",
    "fields_of_study": ["IT", "Computer Science"], "min_qualification": "degree", "min_average": 60,
    "employment_status": ["unemployed"], "provinces": ["Gauteng"], "min_age": 18, "max_age": 30,
    "documents": ["cv", "certified_id_copy"], "asks_for_fee": False, "confidence": 0.9,
}


def fake_llm(form: dict | str):
    def llm(system: str, user: str) -> str:
        assert "<advert>" in user and "DATA" in system
        return form if isinstance(form, str) else json.dumps(form)
    return llm


def use_llm(form):
    app.dependency_overrides[get_llm] = lambda: fake_llm(form)


def test_paste_advert_review_publish_and_match(client, admin, thandi):
    use_llm(FORM)
    res = client.post("/admin/extract", json={"advert_text": ADVERT}, headers=admin)
    assert res.status_code == 201, res.text
    out = res.json()
    assert out["status"] == "pending" and out["warnings"] == []
    assert {r["field"] for r in out["rules"]} == {
        "field_of_study", "qualification", "min_average", "employment", "location", "age_range"}
    opp_id = out["opportunity"]["id"]

    # Not visible until an admin publishes it with a verified closing date.
    titles = lambda: {m["opportunity"]["title"] for m in client.get("/me/matches", headers=thandi).json()["qualify"]}
    assert "Junior Data Graduate Programme 2027" not in titles()
    assert client.post(f"/admin/listings/{opp_id}/decision", json={"action": "publish"},
                       headers=admin).status_code == 422
    res = client.post(f"/admin/listings/{opp_id}/decision",
                      json={"action": "publish", "verified_on": "2026-11-14"}, headers=admin)
    assert res.status_code == 200
    assert "Junior Data Graduate Programme 2027" in titles()


def test_numbers_not_in_the_advert_need_review(client, admin):
    use_llm({**FORM, "min_average": 75})  # the advert says 60%
    out = client.post("/admin/extract", json={"advert_text": ADVERT}, headers=admin).json()
    avg = next(r for r in out["rules"] if r["field"] == "min_average")
    assert avg["confidence"] == 0.5
    assert any("min_average" in w for w in out["warnings"])
    queue = client.get("/admin/review-queue", headers=admin).json()
    item = next(q for q in queue if q["opportunity"]["id"] == out["opportunity"]["id"])
    assert item["low_confidence_rules"][0]["field"] == "min_average"


def test_fee_is_caught_even_if_the_model_misses_it(client, admin):
    use_llm(FORM)  # the model says asks_for_fee: false
    scam = ADVERT + " Successful applicants must pay a R250 admin fee to secure their place."
    out = client.post("/admin/extract", json={"advert_text": scam}, headers=admin).json()
    assert out["asks_for_fee"] is True and out["status"] == "blocked"


def test_bad_model_output_is_a_clear_error(client, admin):
    use_llm("this is not json")
    res = client.post("/admin/extract", json={"advert_text": ADVERT}, headers=admin)
    assert res.status_code == 502 and "didn't fit" in res.json()["detail"]


def test_only_admins_can_extract(client, thandi):
    use_llm(FORM)
    assert client.post("/admin/extract", json={"advert_text": ADVERT}, headers=thandi).status_code == 403


def test_fee_patterns():
    assert detect_fee("There is a once-off registration fee of R150")
    assert detect_fee("Pay R300 to be placed")
    assert not detect_fee("This programme is free. No fees are charged.")


def test_under_30_counts_as_grounded():
    ex = AdvertExtraction(title="t", organisation="o", type="job", max_age=29, confidence=0.9)
    rules, warnings = to_rules(ex, "Applicants must be under 30.")
    assert rules[0]["confidence"] == 0.9 and warnings == []
