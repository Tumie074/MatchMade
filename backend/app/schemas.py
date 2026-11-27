"""Request and response shapes. FastAPI turns these into the OpenAPI contract at /docs."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, EmailStr, Field

Qualification = Literal["matric", "certificate", "diploma", "degree", "honours", "masters", "doctorate"]
Employment = Literal["unemployed", "employed", "student", "self_employed"]
OppType = Literal[
    "job", "learnership", "bursary", "internship", "graduate_programme", "funding",
    "hackathon", "competition", "short_course", "workshop", "volunteering", "fellowship",
]
Mode = Literal["in_person", "online", "hybrid"]
RuleField = Literal[
    "field_of_study", "qualification", "min_average", "employment", "location", "age_range",
    "max_experience_months", "no_previous_graduate_programme", "certificate",
]
PROVINCES = [
    "Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal", "Limpopo",
    "Mpumalanga", "North West", "Northern Cape", "Western Cape",
]


# ---------- Auth ----------

class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: Literal["youth", "founder"] = "youth"


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str


class ConsentIn(BaseModel):
    accept: Literal[True] = Field(default=True, description="The user agrees to the privacy notice.")
    consent_type: Literal["popia", "partner_share"] = "popia"
    opportunity_id: uuid.UUID | None = Field(default=None, description="Required for partner_share (BR-13).")


class ConsentOut(BaseModel):
    consent_type: str
    opportunity_id: uuid.UUID | None
    consent_given_at: datetime
    policy_version: str


class PrefIn(BaseModel):
    channel: Literal["push", "email", "ics"]
    enabled: bool = True
    offsets_days: list[int] = Field(default_factory=lambda: [7, 3, 1])


class LoginIn(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    email: str | None
    role: str
    consent_given_at: datetime | None


# ---------- Profile ----------

class CertificateIn(BaseModel):
    name: str = Field(min_length=2, max_length=150, examples=["Cloud Fundamentals"])


class ProfileIn(BaseModel):
    qualification_level: Qualification | None = None
    field_of_study: str | None = Field(default=None, max_length=100)
    average_pct: int | None = Field(default=None, ge=0, le=100)
    province: Literal[tuple(PROVINCES)] | None = None  # type: ignore[valid-type]
    area: str | None = Field(default=None, max_length=100)
    birth_year: int | None = Field(default=None, ge=1960, le=2015)
    employment_status: Employment | None = None
    experience_months: int | None = Field(default=None, ge=0, le=600)
    been_on_graduate_programme: bool | None = None
    interests: list[str] = Field(default_factory=list, max_length=20)
    certificates: list[str] = Field(default_factory=list, max_length=50)
    display_name: str | None = Field(default=None, max_length=60)
    qualification_title: str | None = Field(default=None, max_length=120)
    skills: list[str] = Field(default_factory=list, max_length=50, description="Skill codes, e.g. sql")
    goals: list[str] = Field(default_factory=list, max_length=20)


class ProfileOut(ProfileIn):
    model_config = ConfigDict(from_attributes=True)
    updated_at: datetime | None = None
    certificate_skills: list[str] = Field(default_factory=list, description="Skills taught by certificates held.")


# ---------- Documents ----------

DocType = Literal["cv", "certified_id_copy", "transcript", "certificate", "matric_certificate",
                  "proof_of_address", "business_plan", "other"]


class DocumentIn(BaseModel):
    type: DocType
    certified_on: date | None = None


class DocumentOut(DocumentIn):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    uploaded_at: datetime
    upload_url: str | None = Field(default=None, description="Short-lived MinIO link (coming in the next stage).")


# ---------- Opportunities and matches ----------

class RuleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    field: str = Field(validation_alias=AliasChoices("field", "kind"))
    operator: str
    value: Any
    confidence: float = 1.0


class OpportunitySummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    type: str
    title: str
    organisation: str
    province: str | None
    closes_on: date | None = Field(description="None means open until filled.")
    source_url: str | None = None
    official_url: str | None
    verified_on: date | None
    starts_on: date | None = Field(default=None, description="Event or programme start (hackathons, courses).")
    ends_on: date | None = None
    mode: str | None = Field(default=None, description="in_person, online or hybrid.")
    cost_zar: int = Field(default=0, description="0 means free. Fee-asking job listings are blocked; events may charge.")


class RuleCheckOut(BaseModel):
    field: str
    kind: str = Field(description="FIELD, QUALIFICATION, MIN_AVERAGE, EMPLOYMENT, LOCATION, AGE_RANGE, SKILL, ...")
    status: Literal["pass", "fail", "unknown"]
    reason: str
    rule_id: uuid.UUID | None = None
    label: str = ""
    badge: str = ""
    user_value: str = "—"
    evidence: list[str] = Field(default_factory=list, description="The why path, one step per item.")


class DocCheckOut(BaseModel):
    document_type: str
    ready: bool
    reason: str
    status: Literal["valid", "expiring", "expired", "missing", "missing_date"] = "valid"
    max_age_days: int | None = None
    days_left: int | None = None


class MatchOut(BaseModel):
    opportunity: OpportunitySummary
    result: Literal["yes", "no", "check_needed"]
    reasons: list[RuleCheckOut]
    missing_profile_fields: list[str]
    documents: list[DocCheckOut]
    readiness_pct: int
    days_left: int | None
    saved: bool = False
    advert_text: str | None = Field(default=None, description="Only on GET /opportunities/{id}.")
    reported: bool = False


class MatchesOut(BaseModel):
    qualify: list[MatchOut] = Field(description="Every rule passes (BR-02).")
    check_needed: list[MatchOut] = Field(description="No rule fails, but the profile is missing something (BR-03).")
    near_misses: list[MatchOut] = Field(description="Exactly one rule fails (FR-06).")
    summary: str


# ---------- Unlock ----------

class UnlockStepOut(BaseModel):
    name: str
    opens: int
    opportunity_ids: list[uuid.UUID]
    cost_zar: int
    duration_hours: int | None
    url: str | None
    skills: list[str] = Field(description="Skills this certificate teaches.")
    provider: str | None = None
    opens_listings: list[OpportunitySummary] = Field(default_factory=list, description="The listings it opens.")


class GraphNodeOut(BaseModel):
    id: str
    label: str
    type: Literal["you", "certificate", "opportunity"]


class GraphEdgeOut(BaseModel):
    source: str
    target: str
    type: str


class UnlockGraphOut(BaseModel):
    nodes: list[GraphNodeOut]
    edges: list[GraphEdgeOut]


# ---------- Saved, reports, admin ----------

class SavedOut(BaseModel):
    opportunity: OpportunitySummary
    reminders_on: bool
    reminder_dates: list[date]


class SavedIn(BaseModel):
    reminders_on: bool = True


class ReportIn(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class ReviewItem(BaseModel):
    opportunity: OpportunitySummary
    status: str
    reasons: list[str]
    report_count: int
    low_confidence_rules: list[RuleOut]
    rules: list[RuleOut] = Field(default_factory=list, description="Every extracted rule, with confidence.")
    scam_flags: list[str] = Field(default_factory=list)
    advert_text: str | None = None
    received: datetime | None = None


class DecisionIn(BaseModel):
    action: Literal["publish", "block", "hide", "edit"]
    note: str | None = Field(default=None, max_length=500)
    verified_on: date | None = Field(
        default=None, description="Set when publishing: the date you checked the closing date on the official source.")
    closes_on: date | None = Field(default=None, description="Correct the closing date if the official source differs.")


class ExtractIn(BaseModel):
    advert_text: str = Field(min_length=40, max_length=20000)
    official_url: str | None = Field(default=None, max_length=500)


class ExtractOut(BaseModel):
    opportunity: OpportunitySummary
    status: str
    asks_for_fee: bool
    rules: list[dict]
    required_documents: list[str]
    warnings: list[str]
