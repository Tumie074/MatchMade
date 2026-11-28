"""Request and response shapes. FastAPI turns these into the OpenAPI contract at /docs."""

from __future__ import annotations

import uuid
import datetime as _dt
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
    id: uuid.UUID | None = None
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
    partner_id: uuid.UUID | None = Field(default=None, description="Set when a Match Made partner posted it: "
                                                                   "feedback is guaranteed.")
    level: str | None = Field(default=None, description="graduate, junior or intermediate (partner listings).")
    pay: str | None = None
    duration: str | None = None


# ---------- Applications (004) ----------

AppStatus = Literal["submitted", "shortlisted", "interview", "unsuccessful", "successful"]


class ApplicationOut(BaseModel):
    id: uuid.UUID
    opportunity_id: uuid.UUID
    status: AppStatus
    applied_on: date
    history: list[str] = Field(default_factory=list)
    interview: dict | None = None
    feedback: dict | None = None
    feedback_due_on: date | None = Field(default=None, description="Partner listings: closing date + FEEDBACK_DUE_DAYS.")
    overdue: bool = False


class MyApplicationOut(ApplicationOut):
    title: str
    org: str
    partner: bool = Field(description="Posted by a partner, so feedback is guaranteed.")
    closes_on: date | None


class FeedbackStatsOut(BaseModel):
    given: int
    total: int
    overdue: int
    due_days: int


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
    trust: list[str] = Field(default_factory=list, description="What Match Made checked about this listing (detail only).")
    application: MyApplicationOut | None = Field(default=None, description="Only on GET /opportunities/{id}.")
    feedback_stats: FeedbackStatsOut | None = Field(default=None, description="Partner listings, on the detail only.")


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


# ---------- Partner (recruiter) portal (004) ----------

PartnerRuleField = Literal[
    "field_of_study", "qualification", "min_average", "employment", "location", "age_range",
    "min_experience_months", "max_experience_months", "skill", "certificate",
]
Level = Literal["graduate", "junior", "intermediate"]


class RuleIn(BaseModel):
    field: PartnerRuleField
    operator: str = Field(max_length=10)
    value: Any


class PreviewIn(BaseModel):
    rules: list[RuleIn] = Field(default_factory=list, max_length=20)


class PoolOut(BaseModel):
    qualified: int = Field(description="Candidates who meet every rule. Counts only: nobody is named.")
    one_away: int = Field(description="Candidates who miss exactly one rule.")
    by_level: dict[str, int]
    pool_size: int


class ListingIn(BaseModel):
    title: str = Field(min_length=3, max_length=120)
    type: Literal["job", "internship", "learnership", "bursary", "graduate_programme"] = "job"
    level: Level = "graduate"
    closes_on: date
    rules: list[RuleIn] = Field(min_length=1, max_length=20)
    advert_text: str = Field(default="", max_length=20000)
    official_url: str | None = Field(default=None, max_length=500, pattern=r"^https://")
    pay: str | None = Field(default=None, max_length=80)
    duration: str | None = Field(default=None, max_length=80)


class ListingCreatedOut(BaseModel):
    id: uuid.UUID
    pool: PoolOut
    status: str = Field(default="live", description="'pending' while the organisation isn't verified yet.")


class OrganisationIn(BaseModel):
    registration_number: str = Field(pattern=r"^\d{4}/\d{6}/\d{2}$", description="CIPC number, e.g. 2019/123456/07")
    website: str = Field(pattern=r"^https://[^\s/]+\.[^\s]+$", max_length=200)
    notes: str | None = Field(default=None, max_length=500)


class OrganisationOut(BaseModel):
    id: uuid.UUID
    organisation: str
    contact_email: str | None
    registration_number: str | None
    website: str | None
    verified_at: datetime | None
    verification_notes: str | None = None
    email_matches_website: bool = Field(description="The contact email's domain is the website's domain.")
    pending_listings: int = 0


class GoogleIn(BaseModel):
    credential: str = Field(min_length=20, max_length=4096, description="The ID token from Google Identity Services.")


class ProvidersOut(BaseModel):
    google_client_id: str | None = None


class InterviewIn(BaseModel):
    # Named `date`, so the type is spelled through the module to keep the annotation unambiguous.
    date: _dt.date
    time: str = Field(pattern=r"^\d{2}:\d{2}$")
    duration: int = Field(default=30, ge=5, le=480)
    mode: Literal["teams", "meet", "in_person"] = "in_person"
    link: str = Field(default="", max_length=500)
    place: str = Field(default="", max_length=200)
    notes: str = Field(default="", max_length=300)


class NextStepIn(BaseModel):
    id: str = Field(max_length=100)
    name: str = Field(max_length=150)
    provider: str | None = Field(default=None, max_length=150)


class FeedbackIn(BaseModel):
    reasons: list[str] = Field(default_factory=list, max_length=10)
    message: str = Field(max_length=2000)
    next_step: NextStepIn | None = None


class StatusIn(BaseModel):
    status: AppStatus
    feedback: FeedbackIn | None = Field(default=None, description="Required for unsuccessful and successful.")
    interview: InterviewIn | None = Field(default=None, description="Required for interview.")


class ApplicantOut(BaseModel):
    name: str
    area: str | None
    has_video: bool = False
    has_photo: bool = False


class IntroVideoInfo(BaseModel):
    exists: bool
    size_bytes: int | None = None
    content_type: str | None = None
    created_at: datetime | None = None


class MatchSnapshotOut(BaseModel):
    met: int
    total: int
    readiness: int


class PartnerApplicationOut(ApplicationOut):
    applicant: ApplicantOut
    match: MatchSnapshotOut


class PartnerListingOut(BaseModel):
    id: uuid.UUID
    title: str
    type: str
    level: str | None
    closes_on: date | None
    closed: bool
    status: str
    feedback_due_on: date | None
    rules: list[RuleOut]
    applicants: list[PartnerApplicationOut]
    pool: PoolOut
    invited: int


class PartnerStatsOut(BaseModel):
    applicants: int
    feedback_given: int
    overdue: int
    due_days: int


class CourseOut(BaseModel):
    id: str
    name: str
    provider: str | None
    kind: str = "certificate"


class PartnerOverviewOut(BaseModel):
    org: str
    listings: list[PartnerListingOut]
    stats: PartnerStatsOut
    can_post: bool = Field(description="False while any applicant's feedback is overdue.")
    verified: bool = Field(default=True, description="False until a Match Made reviewer verifies the organisation.")
    organisation: OrganisationOut | None = None
    courses: list[CourseOut] = Field(description="Courses a partner can suggest as a next step in feedback.")
