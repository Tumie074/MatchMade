"""Unit tests for the rule engine and Unlock ranking (no database)."""

from datetime import date

from app.engine.matching import (
    CHECK,
    NO,
    YES,
    DocRequirement,
    DocumentData,
    OpportunityData,
    ProfileData,
    RuleData,
    check_rule,
    evaluate,
)
from app.engine.unlock import StepCandidate, rank_steps

TODAY = date(2026, 11, 14)

THANDI = ProfileData(
    qualification_level="degree", field_of_study="IT", average_pct=68, province="Gauteng",
    birth_year=2004, employment_status="unemployed", experience_months=0,
    been_on_graduate_programme=False,
)


def rule(field, op, value):
    return RuleData(field, op, value)


def test_each_rule_type_passes_for_thandi():
    rules = [
        rule("field_of_study", "in", ["IT", "Computer Science"]),
        rule("qualification", "gte", "degree"),
        rule("min_average", "gte", 65),
        rule("employment", "in", ["unemployed"]),
        rule("location", "in", ["Gauteng"]),
        rule("age_range", "between", [18, 30]),
        rule("max_experience_months", "lte", 12),
        rule("no_previous_graduate_programme", "eq", True),
    ]
    for r in rules:
        assert check_rule(r, THANDI, TODAY).status == "pass", r.field


def test_failure_gives_a_readable_reason():
    c = check_rule(rule("min_average", "gte", 70), THANDI, TODAY)
    assert c.status == "fail"
    assert "70%" in c.reason and "68%" in c.reason


def test_missing_profile_data_is_check_needed_not_a_guess():
    p = ProfileData(qualification_level="degree")  # no average
    opp = OpportunityData(1, (rule("qualification", "gte", "degree"), rule("min_average", "gte", 65)))
    ev = evaluate(opp, p, [], TODAY)
    assert ev.result == CHECK
    assert ev.missing_fields == ["average"]


def test_a_failure_beats_unknown():
    p = ProfileData(qualification_level="matric")
    opp = OpportunityData(1, (rule("qualification", "gte", "degree"), rule("min_average", "gte", 65)))
    assert evaluate(opp, p, [], TODAY).result == NO


def test_borderline_age_from_birth_year_is_check_needed():
    # Born 1996: 29 or 30 in 2026, so "max 29" depends on the birthday.
    p = ProfileData(birth_year=1996)
    assert check_rule(rule("age_range", "between", [18, 29]), p, TODAY).status == "unknown"
    assert check_rule(rule("age_range", "between", [18, 35]), p, TODAY).status == "pass"


def test_readiness_counts_rules_and_documents():
    opp = OpportunityData(
        1,
        (rule("qualification", "gte", "degree"), rule("min_average", "gte", 65)),
        (DocRequirement("cv"), DocRequirement("certified_id_copy")),
    )
    docs = [DocumentData("cv"), DocumentData("certified_id_copy", date(2026, 6, 1))]  # ID copy too old
    ev = evaluate(opp, THANDI, docs, TODAY)
    assert ev.result == YES
    assert ev.readiness_pct == 75  # 2 rules + 1 of 2 documents
    assert "recertified" in [d for d in ev.documents if not d.ready][0].reason


def test_advert_can_set_its_own_document_age():
    req = DocRequirement("certified_id_copy", max_age_days=180)
    opp = OpportunityData(1, (), (req,))
    ev = evaluate(opp, THANDI, [DocumentData("certified_id_copy", date(2026, 6, 1))], TODAY)
    assert ev.readiness_pct == 100


def test_unlock_ranks_by_doors_then_cost():
    opps = [
        OpportunityData(1, (rule("certificate", "has", "AZ-900"),)),
        OpportunityData(2, (rule("certificate", "has", "AZ-900"), rule("min_average", "gte", 60))),
        OpportunityData(3, (rule("certificate", "has", "Paid Cert"),)),
        OpportunityData(4, (rule("certificate", "has", "Free Cert"),)),
        OpportunityData(5, (rule("certificate", "has", "AZ-900"), rule("min_average", "gte", 90))),
    ]
    cands = [StepCandidate("Paid Cert", cost_zar=1500), StepCandidate("AZ-900"), StepCandidate("Free Cert")]
    steps = rank_steps(THANDI, opps, cands, [], TODAY)
    assert [(s.name, s.opens) for s in steps] == [("AZ-900", 2), ("Free Cert", 1), ("Paid Cert", 1)]
    assert steps[0].opportunity_ids == [1, 2]  # not 5: the average still fails


def test_unlock_skips_certificates_already_held():
    p = ProfileData(certificates=("AZ-900",))
    steps = rank_steps(p, [OpportunityData(1, (rule("certificate", "has", "AZ-900"),))],
                       [StepCandidate("AZ-900")], [], TODAY)
    assert steps == []


def test_field_abbreviations_match():
    p = ProfileData(field_of_study="Information Technology")
    assert check_rule(rule("field_of_study", "in", ["IT", "CS"]), p, TODAY).status == "pass"
    assert check_rule(rule("field_of_study", "in", ["Statistics"]), ProfileData(field_of_study="Maths"),
                      TODAY).status == "pass"
