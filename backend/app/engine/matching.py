"""The matching engine: plain, deterministic rule checks (BR-01 to BR-06).

The AI only extracts rules from adverts. This module makes every yes or no, and every
result carries a reason a young person can read. It has no database code, so it is easy to
unit-test: routers convert database rows into the dataclasses below.
"""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import date
from typing import Any

QUALIFICATION_LEVELS = ["matric", "certificate", "diploma", "degree", "honours", "masters", "doctorate"]
# South African NQF levels for each qualification name (profiles store the NQF number).
NQF = {"matric": 4, "certificate": 5, "diploma": 6, "degree": 7, "honours": 8, "masters": 9, "doctorate": 10}
NQF_TO_NAME = {v: k for k, v in NQF.items()}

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
    skills: tuple[str, ...] = ()            # skill codes: declared, plus taught by certificates held
    area: str | None = None                 # e.g. Soweto (its province is in `province`)
    field_ancestors: tuple[str, ...] = ()   # e.g. IT -> ("ICT", "STEM"), from the field hierarchy


@dataclass(frozen=True)
class RuleData:
    field: str
    operator: str
    value: Any
    id: Any = None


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
    id: Any
    rules: tuple[RuleData, ...]
    required_documents: tuple[DocRequirement, ...] = ()


@dataclass
class RuleCheck:
    field: str
    status: str  # pass, fail, unknown
    reason: str
    missing: str | None = None  # the profile field to fill in when status is unknown
    # Filled in by describe(): what the app shows for each rule.
    rule_id: Any = None
    label: str = ""                 # "Average 65% or more"
    badge: str = ""                 # "Avg 65%+"
    user_value: str = "—"           # "68%"
    evidence: list[str] = field(default_factory=list)  # the "why" path, step by step


@dataclass
class DocCheck:
    document_type: str
    ready: bool
    reason: str
    status: str = "valid"           # valid, expiring, expired, missing, missing_date
    max_age_days: int | None = None
    days_left: int | None = None


@dataclass
class Evaluation:
    opportunity_id: Any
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


# Adverts and people write fields differently; compare them in one spelling.
FIELD_ALIASES = {
    "it": "information technology", "i.t.": "information technology",
    "cs": "computer science", "compsci": "computer science",
    "is": "information systems", "informatics": "information systems",
    "information and communication technology": "ict", "information & communication technology": "ict",
    "statistics": "mathematics & statistics", "maths": "mathematics & statistics",
    "mathematics": "mathematics & statistics", "data analytics": "data science",
}


def _field(text: str) -> str:
    n = _norm(text)
    return FIELD_ALIASES.get(n, n)


def _join(items: list[str], word: str = "or") -> str:
    items = [str(i) for i in items]
    return items[0] if len(items) == 1 else f"{', '.join(items[:-1])} {word} {items[-1]}"


def _years(months: int) -> str:
    """36 -> '3 years', 18 -> '18 months' (whole years read better when they fit)."""
    if months and months % 12 == 0:
        y = months // 12
        return f"{y} year" if y == 1 else f"{y} years"
    return f"{months} month" if months == 1 else f"{months} months"


def _unknown(field_name: str, need: str, label: str) -> RuleCheck:
    return RuleCheck(field_name, UNKNOWN, f"{need}; add your {label} to your profile to check.", missing=label)


def check_rule(rule: RuleData, p: ProfileData, today: date) -> RuleCheck:
    """Check one rule. Missing profile data gives 'unknown', never a guessed yes (BR-03)."""
    f, v = rule.field, rule.value

    if f == "field_of_study":
        need = f"Needs a qualification in {_join(list(v))}"
        if p.field_of_study is None:
            return _unknown(f, need, "field of study")
        wanted = {_field(x) for x in v}
        if _field(p.field_of_study) in wanted:
            return RuleCheck(f, PASS, f"{need}; you studied {p.field_of_study}.")
        broader = next((a for a in p.field_ancestors if _field(a) in wanted), None)
        if broader:  # SUBFIELD_OF: an IT student matches an ICT rule
            return RuleCheck(f, PASS, f"{need}; you studied {p.field_of_study}, which counts as {broader}.")
        return RuleCheck(f, FAIL, f"{need}; you studied {p.field_of_study}.")

    if f == "qualification":
        name = NQF_TO_NAME.get(v, v) if isinstance(v, int) else v
        need = f"Needs at least a {name} (NQF {NQF.get(name, '?')})"
        if p.qualification_level is None:
            return _unknown(f, need, "qualification")
        ok = NQF[p.qualification_level] >= NQF[name]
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

    if f == "min_experience_months":
        need = f"Needs at least {_years(v)} of work experience"
        if p.experience_months is None:
            return _unknown(f, need, "work experience")
        ok = p.experience_months >= v
        return RuleCheck(f, PASS if ok else FAIL, f"{need}; you have {_years(p.experience_months)}.")

    if f == "no_previous_graduate_programme":
        need = "Only for people who have never been on a graduate programme"
        if p.been_on_graduate_programme is None:
            return _unknown(f, need, "graduate programme history")
        ok = not p.been_on_graduate_programme
        return RuleCheck(f, PASS if ok else FAIL, need + ("." if ok else "; you have been on one."))

    if f == "skill":
        ok = _norm(v) in {_norm(x) for x in p.skills}
        return RuleCheck(f, PASS if ok else FAIL,
                         f"Needs the {v} skill" + ("; your certificates cover it." if ok
                                                   else "; a certificate that teaches it would unlock this."))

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
    certified = req.document_type.startswith("certified")
    max_days = req.max_age_days if req.max_age_days is not None else (default_days if certified else None)
    if not found:
        return DocCheck(req.document_type, False, f"Upload your {label}.", "missing", max_days)
    if max_days is None:
        return DocCheck(req.document_type, True, f"Your {label} is ready.", "valid", None)
    dated = [d for d in found if d.certified_on is not None]
    if not dated:
        return DocCheck(req.document_type, False, f"Add the date your {label} was certified.", "missing_date", max_days)
    newest = max(d.certified_on for d in dated)
    left = max_days - (today - newest).days
    if left < 0:
        months = round(max_days / 30)
        return DocCheck(req.document_type, False, f"Your {label} is older than {months} months; get it recertified.",
                        "expired", max_days, left)
    status = "expiring" if left <= 14 else "valid"
    return DocCheck(req.document_type, True, f"Your {label} is ready.", status, max_days, left)


RULE_KIND = {  # engine field -> the app's rule kind
    "field_of_study": "FIELD", "qualification": "QUALIFICATION", "min_average": "MIN_AVERAGE",
    "employment": "EMPLOYMENT", "location": "LOCATION", "age_range": "AGE_RANGE", "skill": "SKILL",
    "certificate": "SKILL", "max_experience_months": "EXPERIENCE", "min_experience_months": "EXPERIENCE",
    "no_previous_graduate_programme": "PROGRAMME_HISTORY",
}
STATUS_WORD = {"unemployed": "Unemployed", "employed": "Employed", "student": "Student",
               "self_employed": "Self-employed"}


def _skill_name(code: str) -> str:
    return code.replace("_", " ").capitalize() if code.islower() else code


def describe(rule: RuleData, p: ProfileData, c: RuleCheck, today: date) -> RuleCheck:
    """Add the label, badge, the user's value and the step-by-step "why" path the app shows."""
    f, v = rule.field, rule.value
    c.rule_id = rule.id
    ok = c.status == PASS
    if c.status == UNKNOWN and c.missing and c.missing != "date of birth":
        c.evidence = [f"Add your {c.missing} to your profile to check this"]

    if f == "field_of_study":
        c.label, c.badge = f"Field: {_join(list(v))}", "/".join(v)
        if p.field_of_study:
            c.user_value = p.field_of_study
            wanted = {_field(x) for x in v}
            if ok and _field(p.field_of_study) in wanted:
                c.evidence = [f"Your field: {p.field_of_study}", "exactly what this advert asks for"]
            elif ok:
                chain = [p.field_of_study]
                for a in p.field_ancestors:
                    chain.append(a)
                    if _field(a) in wanted:
                        break
                c.evidence = [f"Your {chain[0]}", *[f"part of {x}" for x in chain[1:]],
                              f"this advert asks for {chain[-1]}"]
            else:
                c.evidence = [f"Your {p.field_of_study}", f"is not part of {_join(list(v))}"]
    elif f == "qualification":
        name = NQF_TO_NAME.get(v, v) if isinstance(v, int) else v
        need = NQF.get(name, 0)
        c.label, c.badge = f"NQF {need}+ qualification", f"NQF {need}+"
        if p.qualification_level:
            mine = NQF[p.qualification_level]
            c.user_value = f"{p.qualification_level.capitalize()} (NQF {mine})"
            c.evidence = [f"Your {p.qualification_level} is NQF {mine}",
                          f"NQF {mine} ≥ NQF {need}" if ok else f"below the NQF {need} needed"]
    elif f == "min_average":
        c.label, c.badge = f"Average ≥ {v}%", f"Avg ≥ {v}%"
        if p.average_pct is not None:
            avg = round(p.average_pct)
            c.user_value = f"{avg}%"
            c.evidence = [f"Your average is {avg}%", f"{avg}% ≥ {v}%" if ok else f"{v - avg} points short of {v}%"]
    elif f == "employment":
        words = [STATUS_WORD.get(x, x) for x in v]
        c.label, c.badge = f"Currently {_join([w.lower() for w in words])}", "/".join(words)
        if p.employment_status:
            mine = STATUS_WORD.get(p.employment_status, p.employment_status)
            c.user_value = mine
            c.evidence = [f"You are {mine.lower()}",
                          "accepted by this advert" if ok else f"this advert needs {_join([w.lower() for w in words])}"]
    elif f == "location":
        c.label, c.badge = f"Lives in {_join(list(v))}", "/".join(v)
        if p.province:
            where = p.area or p.province
            c.user_value = where
            if ok and p.area:
                c.evidence = [f"You live in {p.area}", f"which is in {p.province}", f"this advert is open to {p.province}"]
            elif ok:
                c.evidence = [f"You live in {p.province}", "open to your province"]
            else:
                c.evidence = [f"You live in {where}", f"this advert is only for {_join(list(v))}"]
    elif f == "age_range":
        lo, hi = v[0], v[1]
        c.label = f"Aged {lo}–{hi}" if lo is not None and hi is not None else (
            f"Aged {lo} or older" if lo is not None else f"Aged {hi} or younger")
        c.badge = (f"{lo}–{hi} yrs" if lo is not None and hi is not None
                   else f"{lo}+ yrs" if lo is not None else f"≤{hi} yrs")
        if p.birth_year:
            a, b = today.year - p.birth_year - 1, today.year - p.birth_year
            c.user_value = f"{a} or {b} this year"
            if c.status == UNKNOWN:
                c.evidence = [f"Born in {p.birth_year}, you are {c.user_value}",
                              "it depends on your birthday", "check your exact age on the official advert"]
            else:
                c.evidence = [f"Born in {p.birth_year}, you are {c.user_value}",
                              "inside the age range" if ok else "outside the age range"]
    elif f in ("skill", "certificate"):
        name = _skill_name(v)
        c.label, c.badge = (f"Skill: {name}", name) if f == "skill" else (f"Certificate: {v}", v)
        c.user_value = "Yes" if ok else "Not yet"
        c.evidence = ([f"You have {name}", "required by this advert"] if ok
                      else [f"This advert needs {name}", "a short certificate can unlock it"])
    elif f == "max_experience_months":
        c.label, c.badge = f"At most {v} months' experience", f"≤{v} months exp."
        if p.experience_months is not None:
            c.user_value = f"{p.experience_months} months"
            c.evidence = [f"You have {p.experience_months} months' experience",
                          "within the limit" if ok else f"more than the {v} months allowed"]
    elif f == "min_experience_months":
        c.label, c.badge = f"{_years(v)}+ work experience", f"{_years(v)}+ exp."
        if p.experience_months is not None:
            c.user_value = _years(p.experience_months)
            c.evidence = [f"You have {_years(p.experience_months)} of experience",
                          "enough for this role" if ok else f"{_years(v - p.experience_months)} short of {_years(v)}"]
    elif f == "no_previous_graduate_programme":
        c.label, c.badge = "Never been on a graduate programme", "First programme"
        if p.been_on_graduate_programme is not None:
            c.user_value = "Yes, before" if p.been_on_graduate_programme else "Never"
            c.evidence = ["You have never been on one" if ok else "You have been on one before",
                          "this programme is for first-timers"]
    else:
        c.label = c.badge = f
    if not c.evidence:
        c.evidence = [c.reason]
    return c


def evaluate(opp: OpportunityData, profile: ProfileData, docs: list[DocumentData], today: date,
             default_days: int = 90) -> Evaluation:
    checks = [describe(r, profile, check_rule(r, profile, today), today) for r in opp.rules]
    doc_checks = [check_document(r, docs, today, default_days) for r in opp.required_documents]

    statuses = {c.status for c in checks}
    result = NO if FAIL in statuses else CHECK if UNKNOWN in statuses else YES  # BR-02, BR-03

    total = len(checks) + len(doc_checks)  # BR-05
    met = sum(c.status == PASS for c in checks) + sum(d.ready for d in doc_checks)
    readiness = round(100 * met / total) if total else 100
    return Evaluation(opp.id, result, checks, doc_checks, readiness)


def with_certificate(profile: ProfileData, certificate: str, skills: tuple[str, ...] = ()) -> ProfileData:
    """The profile as it would be after earning a certificate (and the skills it TEACHES)."""
    return replace(profile, certificates=(*profile.certificates, certificate), skills=(*profile.skills, *skills))
