"""The matching engine: plain, deterministic rule checks (BR-01 to BR-06).

The AI only extracts rules from adverts. This module makes every yes or no, and every
result carries a reason a young person can read. It has no database code, so it is easy to
unit-test: routers convert database rows into the dataclasses below.
"""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import date
from typing import Any

QUALIFICATION_LEVELS = ["matric", "certificate", "diploma", "degree", "honours", "masters"]

YES, NO, CHECK = "yes", "no", "check_needed"
PASS, FAIL, UNKNOWN = "pass", "fail", "unknown"


@dataclass(frozen=True)
class ProfileData:
    qualification_level: str | None = None
    field_of_study: str | None = None
    average_pct: int | None = None
    province: str | None = None
    birth_year: int | None = None
    employment_status: str | None = None
    experience_months: int | None = None
    been_on_graduate_programme: bool | None = None
    certificates: tuple[str, ...] = ()


@dataclass(frozen=True)
class RuleData:
    field: str
    operator: str
    value: Any
    id: int | None = None


@dataclass(frozen=True)
class DocRequirement:
    document_type: str
    max_age_days: int | None = None


@dataclass(frozen=True)
class DocumentData:
    type: str
    certified_on: date | None = None


@dataclass(frozen=True)
class OpportunityData:
    id: int
    rules: tuple[RuleData, ...]
    required_documents: tuple[DocRequirement, ...] = ()


@dataclass
class RuleCheck:
    field: str
    status: str  # pass, fail, unknown
    reason: str
    missing: str | None = None  # the profile field to fill in when status is unknown


@dataclass
class DocCheck:
    document_type: str
    ready: bool
    reason: str


@dataclass
class Evaluation:
    opportunity_id: int
    result: str  # yes, no, check_needed
    checks: list[RuleCheck] = field(default_factory=list)
    documents: list[DocCheck] = field(default_factory=list)
    readiness_pct: int = 0

    @property
    def rules_met(self) -> list[str]:
        return [c.reason for c in self.checks if c.status == PASS]

    @property
    def rules_failed(self) -> list[str]:
        return [c.reason for c in self.checks if c.status == FAIL]

    @property
    def missing_fields(self) -> list[str]:
        return sorted({c.missing for c in self.checks if c.missing})


def _norm(text: str) -> str:
    return " ".join(text.lower().split())


def _join(items: list[str], word: str = "or") -> str:
    items = [str(i) for i in items]
    return items[0] if len(items) == 1 else f"{', '.join(items[:-1])} {word} {items[-1]}"


def _unknown(field_name: str, need: str, label: str) -> RuleCheck:
    return RuleCheck(field_name, UNKNOWN, f"{need}; add your {label} to your profile to check.", missing=label)


def check_rule(rule: RuleData, p: ProfileData, today: date) -> RuleCheck:
    """Check one rule. Missing profile data gives 'unknown', never a guessed yes (BR-03)."""
    f, v = rule.field, rule.value

    if f == "field_of_study":
        need = f"Needs a qualification in {_join(list(v))}"
        if p.field_of_study is None:
            return _unknown(f, need, "field of study")
        ok = _norm(p.field_of_study) in {_norm(x) for x in v}
        return RuleCheck(f, PASS if ok else FAIL, f"{need}; you studied {p.field_of_study}.")

    if f == "qualification":
        need = f"Needs at least a {v}"
        if p.qualification_level is None:
            return _unknown(f, need, "qualification")
        ok = QUALIFICATION_LEVELS.index(p.qualification_level) >= QUALIFICATION_LEVELS.index(v)
        return RuleCheck(f, PASS if ok else FAIL, f"{need}; you have a {p.qualification_level}.")

    if f == "min_average":
        need = f"Needs an average of {v}% or more"
        if p.average_pct is None:
            return _unknown(f, need, "average")
        ok = p.average_pct >= v
        return RuleCheck(f, PASS if ok else FAIL, f"{need}; yours is {p.average_pct}%.")

    if f == "employment":
        need = f"Open to people who are {_join(list(v))}"
        if p.employment_status is None:
            return _unknown(f, need, "employment status")
        ok = p.employment_status in v
        return RuleCheck(f, PASS if ok else FAIL, f"{need}; you are {p.employment_status}.")

    if f == "location":
        need = f"Open to people in {_join(list(v))}"
        if p.province is None:
            return _unknown(f, need, "province")
        ok = _norm(p.province) in {_norm(x) for x in v}
        return RuleCheck(f, PASS if ok else FAIL, f"{need}; you live in {p.province}.")

    if f == "age_range":
        lo, hi = v[0], v[1]
        need = (f"Age {lo}–{hi}" if lo is not None and hi is not None
                else f"Age {lo} or older" if lo is not None else f"Age {hi} or younger")
        if p.birth_year is None:
            return _unknown(f, need, "birth year")
        # With only a birth year, someone is one of two ages this year.
        ages = {today.year - p.birth_year - 1, today.year - p.birth_year}
        fits = {(lo is None or a >= lo) and (hi is None or a <= hi) for a in ages}
        if fits == {True}:
            return RuleCheck(f, PASS, f"{need}; you qualify.")
        if fits == {False}:
            return RuleCheck(f, FAIL, f"{need}; you are outside this range.")
        return RuleCheck(f, UNKNOWN, f"{need}; your birthday decides it, so check the advert.",
                         missing="date of birth")

    if f == "max_experience_months":
        need = f"Allows at most {v} months' work experience"
        if p.experience_months is None:
            return _unknown(f, need, "work experience")
        ok = p.experience_months <= v
        return RuleCheck(f, PASS if ok else FAIL, f"{need}; you have {p.experience_months}.")

    if f == "no_previous_graduate_programme":
        need = "Only for people who have never been on a graduate programme"
        if p.been_on_graduate_programme is None:
            return _unknown(f, need, "graduate programme history")
        ok = not p.been_on_graduate_programme
        return RuleCheck(f, PASS if ok else FAIL, need + ("." if ok else "; you have been on one."))

    if f == "certificate":
        ok = _norm(v) in {_norm(c) for c in p.certificates}
        return RuleCheck(f, PASS if ok else FAIL,
                         f"Needs the {v} certificate" + ("; you have it." if ok else "; you don't have it yet."))

    # A rule type the engine doesn't know: never guess.
    return RuleCheck(f, UNKNOWN, f"This advert has a rule we can't check automatically ({f}); read the advert.",
                     missing=None)


def check_document(req: DocRequirement, docs: list[DocumentData], today: date, default_days: int) -> DocCheck:
    """Is a required document uploaded and recent enough? (BR-06)"""
    label = req.document_type.replace("_", " ")
    found = [d for d in docs if _norm(d.type) == _norm(req.document_type)]
    if not found:
        return DocCheck(req.document_type, False, f"Upload your {label}.")
    certified = req.document_type.startswith("certified")
    max_days = req.max_age_days if req.max_age_days is not None else (default_days if certified else None)
    if max_days is None:
        return DocCheck(req.document_type, True, f"Your {label} is ready.")
    dated = [d for d in found if d.certified_on is not None]
    if not dated:
        return DocCheck(req.document_type, False, f"Add the date your {label} was certified.")
    newest = max(d.certified_on for d in dated)
    age = (today - newest).days
    if age > max_days:
        months = round(max_days / 30)
        return DocCheck(req.document_type, False,
                        f"Your {label} is older than {months} months; get it recertified.")
    return DocCheck(req.document_type, True, f"Your {label} is ready.")


def evaluate(opp: OpportunityData, profile: ProfileData, docs: list[DocumentData], today: date,
             default_days: int = 90) -> Evaluation:
    checks = [check_rule(r, profile, today) for r in opp.rules]
    doc_checks = [check_document(r, docs, today, default_days) for r in opp.required_documents]

    statuses = {c.status for c in checks}
    result = NO if FAIL in statuses else CHECK if UNKNOWN in statuses else YES  # BR-02, BR-03

    total = len(checks) + len(doc_checks)  # BR-05
    met = sum(c.status == PASS for c in checks) + sum(d.ready for d in doc_checks)
    readiness = round(100 * met / total) if total else 100
    return Evaluation(opp.id, result, checks, doc_checks, readiness)


def with_certificate(profile: ProfileData, certificate: str) -> ProfileData:
    return replace(profile, certificates=(*profile.certificates, certificate))
