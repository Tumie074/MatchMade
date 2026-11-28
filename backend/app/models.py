"""ORM mapping of the PostgreSQL schema in database/postgres/migrations (001 by Thami, 002 alignment).

The SQL migrations are the source of truth for PostgreSQL. These classes must match them.
On SQLite (quick local runs and tests) the same classes create an equivalent schema.
No South African ID numbers are stored.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Integer,
    LargeBinary,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    and_,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, foreign, mapped_column, relationship

from .db import Base

SCHEMA = "app"
TextList = JSON().with_variant(ARRAY(Text), "postgresql")
Json = JSON().with_variant(JSONB, "postgresql")
IntList = JSON().with_variant(ARRAY(SmallInteger), "postgresql")
NullableJson = JSON(none_as_null=True).with_variant(JSONB(none_as_null=True), "postgresql")  # None -> SQL NULL


def now() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> uuid.UUID:
    return uuid.uuid4()


class Partner(Base):
    __tablename__ = "partners"
    __table_args__ = {"schema": SCHEMA}

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    organisation: Mapped[str] = mapped_column(Text)
    contact_email: Mapped[str | None] = mapped_column(Text)
    plan: Mapped[str] = mapped_column(Text, default="free")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    # 006: verified by a Match Made reviewer before listings go live without review
    registration_number: Mapped[str | None] = mapped_column(Text)  # CIPC, e.g. 2019/123456/07
    website: Mapped[str | None] = mapped_column(Text)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # The reviewer's user id. PostgreSQL enforces the link (migration 006); left out of the model because
    # users -> partners -> users would be a cycle that SQLite can't drop in order on a demo reset.
    verified_by: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    verification_notes: Mapped[str | None] = mapped_column(Text)


class User(Base):
    __tablename__ = "users"
    __table_args__ = {"schema": SCHEMA}

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    b2c_subject_id: Mapped[str | None] = mapped_column(Text, unique=True)
    google_sub: Mapped[str | None] = mapped_column(Text, unique=True)  # 006: Sign in with Google
    email: Mapped[str | None] = mapped_column(Text, unique=True)
    phone: Mapped[str | None] = mapped_column(Text)
    password_hash: Mapped[str | None] = mapped_column(Text)
    role: Mapped[str] = mapped_column(Text, default="youth")  # youth, founder, partner, admin
    partner_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey(f"{SCHEMA}.partners.id", ondelete="SET NULL"))
    consent_given_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    profile: Mapped[Profile | None] = relationship(back_populates="user")
    documents: Mapped[list[Document]] = relationship(order_by="Document.uploaded_at")
    saved: Mapped[list[SavedItem]] = relationship()


class Profile(Base):
    __tablename__ = "profiles"
    __table_args__ = {"schema": SCHEMA}

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey(f"{SCHEMA}.users.id", ondelete="CASCADE"), primary_key=True)
    qualification_level: Mapped[int | None] = mapped_column(SmallInteger)  # NQF level 1-10
    field_of_study: Mapped[str | None] = mapped_column(Text)
    average_pct: Mapped[float | None] = mapped_column(Numeric(5, 2, asdecimal=False))
    province: Mapped[str | None] = mapped_column(Text)
    area: Mapped[str | None] = mapped_column(Text)
    birth_year: Mapped[int | None] = mapped_column(SmallInteger)
    employment_status: Mapped[str | None] = mapped_column(Text)
    interests: Mapped[list[str]] = mapped_column(TextList, default=list)
    experience_months: Mapped[int | None] = mapped_column(SmallInteger)
    been_on_graduate_programme: Mapped[bool | None] = mapped_column(Boolean)
    certificates: Mapped[list[str]] = mapped_column(TextList, default=list)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)
    # 003
    display_name: Mapped[str | None] = mapped_column(Text)
    qualification_title: Mapped[str | None] = mapped_column(Text)
    skills: Mapped[list[str]] = mapped_column(TextList, default=list)
    goals: Mapped[list[str]] = mapped_column(TextList, default=list)

    user: Mapped[User] = relationship(back_populates="profile")


class NotificationPreference(Base):
    __tablename__ = "notification_preferences"
    __table_args__ = (UniqueConstraint("user_id", "channel"), {"schema": SCHEMA})

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey(f"{SCHEMA}.users.id", ondelete="CASCADE"))
    channel: Mapped[str] = mapped_column(Text, default="push")
    reminders_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    offsets_days: Mapped[list[int]] = mapped_column(IntList, default=lambda: [7, 3, 1])  # 003
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


class Document(Base):
    __tablename__ = "documents"
    __table_args__ = {"schema": SCHEMA}

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey(f"{SCHEMA}.users.id", ondelete="CASCADE"), index=True)
    type: Mapped[str] = mapped_column(Text)  # cv, certified_id_copy, transcript, ...
    blob_path: Mapped[str | None] = mapped_column(Text)  # MinIO object key once uploaded
    certified_on: Mapped[date | None] = mapped_column(Date)
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Opportunity(Base):
    __tablename__ = "opportunities"
    __table_args__ = {"schema": SCHEMA}

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    partner_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey(f"{SCHEMA}.partners.id", ondelete="SET NULL"))
    type: Mapped[str] = mapped_column(Text)
    title: Mapped[str] = mapped_column(Text)
    organisation: Mapped[str] = mapped_column(Text)
    source_url: Mapped[str | None] = mapped_column(Text)
    official_url: Mapped[str | None] = mapped_column(Text)
    closes_on: Mapped[date | None] = mapped_column(Date)  # None = open until filled
    verified_on: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(Text, default="pending")  # pending, live, hidden, blocked, closed
    current_advert_version: Mapped[int] = mapped_column(Integer, default=1)
    graph_opportunity_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    # 002
    slug: Mapped[str | None] = mapped_column(Text, unique=True)
    province: Mapped[str | None] = mapped_column(Text)
    asks_for_fee: Mapped[bool] = mapped_column(Boolean, default=False)
    starts_on: Mapped[date | None] = mapped_column(Date)
    ends_on: Mapped[date | None] = mapped_column(Date)
    mode: Mapped[str | None] = mapped_column(Text)
    cost_zar: Mapped[int] = mapped_column(Integer, default=0)
    # 004
    level: Mapped[str | None] = mapped_column(Text)  # graduate, junior, intermediate
    pay: Mapped[str | None] = mapped_column(Text)
    duration: Mapped[str | None] = mapped_column(Text)
    invited_count: Mapped[int] = mapped_column(Integer, default=0)

    versions: Mapped[list[AdvertVersion]] = relationship(back_populates="opportunity", order_by="AdvertVersion.version")
    current: Mapped[AdvertVersion | None] = relationship(
        primaryjoin=lambda: and_(
            foreign(AdvertVersion.opportunity_id) == Opportunity.id,
            foreign(AdvertVersion.version) == Opportunity.current_advert_version,
        ),
        viewonly=True,
        uselist=False,
    )

    @property
    def rules(self) -> list[Rule]:
        return self.current.rules if self.current else []

    @property
    def required_documents(self) -> list[RequiredDocument]:
        return self.current.required_documents if self.current else []


class AdvertVersion(Base):
    """One immutable snapshot of an advert. Matching always uses the current version."""

    __tablename__ = "advert_versions"
    __table_args__ = {"schema": SCHEMA}

    opportunity_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey(f"{SCHEMA}.opportunities.id", ondelete="RESTRICT"), primary_key=True)
    version: Mapped[int] = mapped_column(Integer, primary_key=True)
    advert_text: Mapped[str] = mapped_column(Text, default="")
    verified_on: Mapped[date | None] = mapped_column(Date)
    extracted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    opportunity: Mapped[Opportunity] = relationship(back_populates="versions")
    rules: Mapped[list[Rule]] = relationship(cascade="all, delete-orphan", order_by="Rule.kind")
    required_documents: Mapped[list[RequiredDocument]] = relationship(cascade="all, delete-orphan")


class AdvertExtraction(Base):
    """What the AI extracted from an advert version, and whether an admin approved it (BR-04)."""

    __tablename__ = "advert_extractions"
    __table_args__ = (
        ForeignKeyConstraint(["opportunity_id", "advert_version"],
                             [f"{SCHEMA}.advert_versions.opportunity_id", f"{SCHEMA}.advert_versions.version"],
                             ondelete="RESTRICT"),
        {"schema": SCHEMA},
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    opportunity_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    advert_version: Mapped[int] = mapped_column(Integer)
    rules: Mapped[Any] = mapped_column(Json, default=dict)
    confidence: Mapped[float | None] = mapped_column(Numeric(4, 3, asdecimal=False))
    review_status: Mapped[str] = mapped_column(Text, default="draft")  # draft, approved, rejected
    extracted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey(f"{SCHEMA}.users.id", ondelete="SET NULL"))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Rule(Base):
    __tablename__ = "rules"
    __table_args__ = (
        ForeignKeyConstraint(["opportunity_id", "advert_version"],
                             [f"{SCHEMA}.advert_versions.opportunity_id", f"{SCHEMA}.advert_versions.version"],
                             ondelete="CASCADE"),
        {"schema": SCHEMA},
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    opportunity_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    advert_version: Mapped[int] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(Text)
    operator: Mapped[str] = mapped_column(Text)
    value: Mapped[Any] = mapped_column(Json)
    confidence: Mapped[float] = mapped_column(Numeric(4, 3, asdecimal=False), default=1.0)
    reviewed: Mapped[bool] = mapped_column(Boolean, default=False)


class RequiredDocument(Base):
    __tablename__ = "required_documents"
    __table_args__ = (
        ForeignKeyConstraint(["opportunity_id", "advert_version"],
                             [f"{SCHEMA}.advert_versions.opportunity_id", f"{SCHEMA}.advert_versions.version"],
                             ondelete="CASCADE"),
        {"schema": SCHEMA},
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    opportunity_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    advert_version: Mapped[int] = mapped_column(Integer)
    document_type: Mapped[str] = mapped_column(Text)
    max_age_days: Mapped[int | None] = mapped_column(Integer)


class ConsentRecord(Base):
    __tablename__ = "consent_records"
    __table_args__ = {"schema": SCHEMA}

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey(f"{SCHEMA}.users.id", ondelete="RESTRICT"), index=True)
    purpose: Mapped[str] = mapped_column(Text)  # popia_processing, partner_share
    opportunity_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey(f"{SCHEMA}.opportunities.id", ondelete="RESTRICT"))
    policy_version: Mapped[str] = mapped_column(Text)
    granted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class SavedItem(Base):
    __tablename__ = "saved_items"
    __table_args__ = (UniqueConstraint("user_id", "opportunity_id"), {"schema": SCHEMA})

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey(f"{SCHEMA}.users.id", ondelete="CASCADE"), index=True)
    opportunity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey(f"{SCHEMA}.opportunities.id", ondelete="RESTRICT"))
    saved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    opportunity: Mapped[Opportunity] = relationship()
    reminders: Mapped[list[Reminder]] = relationship(cascade="all, delete-orphan", passive_deletes=True,
                                                     order_by="Reminder.remind_on")


class Reminder(Base):
    __tablename__ = "reminders"
    __table_args__ = (UniqueConstraint("saved_item_id", "offset_days", "channel"), {"schema": SCHEMA})

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    saved_item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey(f"{SCHEMA}.saved_items.id", ondelete="CASCADE"))
    remind_on: Mapped[date] = mapped_column(Date)
    offset_days: Mapped[int] = mapped_column(SmallInteger)  # 7, 3, 1
    channel: Mapped[str] = mapped_column(Text, default="push")
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Report(Base):
    __tablename__ = "reports"
    __table_args__ = (UniqueConstraint("user_id", "opportunity_id"), {"schema": SCHEMA})

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    opportunity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey(f"{SCHEMA}.opportunities.id", ondelete="RESTRICT"))
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey(f"{SCHEMA}.users.id", ondelete="RESTRICT"))
    reason: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, default="open")  # open, reviewed, dismissed
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class ListingDecision(Base):
    """Audit trail of every publish, edit, block or hide (STRIDE: repudiation)."""

    __tablename__ = "listing_decisions"
    __table_args__ = {"schema": SCHEMA}

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    opportunity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey(f"{SCHEMA}.opportunities.id", ondelete="RESTRICT"))
    admin_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey(f"{SCHEMA}.users.id", ondelete="RESTRICT"))
    decision: Mapped[str] = mapped_column(Text)  # publish, edit, block, hide
    reason: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class MatchResult(Base):
    __tablename__ = "matches"
    __table_args__ = (
        UniqueConstraint("user_id", "opportunity_id", "advert_version"),
        ForeignKeyConstraint(["opportunity_id", "advert_version"],
                             [f"{SCHEMA}.advert_versions.opportunity_id", f"{SCHEMA}.advert_versions.version"],
                             ondelete="RESTRICT"),
        {"schema": SCHEMA},
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey(f"{SCHEMA}.users.id", ondelete="CASCADE"))
    opportunity_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    advert_version: Mapped[int] = mapped_column(Integer)
    result: Mapped[str] = mapped_column(Text)  # yes, no, check_needed
    rules_met: Mapped[list[str]] = mapped_column(Json, default=list)
    rules_failed: Mapped[list[str]] = mapped_column(Json, default=list)
    readiness_pct: Mapped[float | None] = mapped_column(Numeric(5, 2, asdecimal=False))
    computed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Application(Base):
    """A young person's application to a listing (004). Partners must give feedback to close it."""

    __tablename__ = "applications"
    __table_args__ = (UniqueConstraint("user_id", "opportunity_id"), {"schema": SCHEMA})

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey(f"{SCHEMA}.users.id", ondelete="CASCADE"))
    opportunity_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey(f"{SCHEMA}.opportunities.id", ondelete="RESTRICT"), index=True)
    advert_version: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(Text, default="submitted")
    applicant_name: Mapped[str] = mapped_column(Text)
    applicant_area: Mapped[str | None] = mapped_column(Text)
    rules_met: Mapped[int] = mapped_column(SmallInteger, default=0)
    rules_total: Mapped[int] = mapped_column(SmallInteger, default=0)
    readiness_pct: Mapped[int] = mapped_column(SmallInteger, default=0)
    history: Mapped[list[str]] = mapped_column(TextList, default=list)
    interview: Mapped[Any] = mapped_column(NullableJson, nullable=True)
    feedback: Mapped[Any] = mapped_column(NullableJson, nullable=True)
    applied_on: Mapped[date] = mapped_column(Date, default=date.today)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)

    opportunity: Mapped[Opportunity] = relationship()


class IntroVideo(Base):
    """A young person's optional introduction video (005). Only partners whose listing they applied to,
    with partner_share consent, can watch it."""

    __tablename__ = "intro_videos"
    __table_args__ = {"schema": SCHEMA}

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey(f"{SCHEMA}.users.id", ondelete="CASCADE"), primary_key=True)
    content_type: Mapped[str] = mapped_column(Text)
    data: Mapped[bytes] = mapped_column(LargeBinary)
    size_bytes: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class ProfilePhoto(Base):
    """An optional profile photo (006), encrypted at rest. Shown to the person, and to partners whose listing
    they applied to with partner_share consent."""

    __tablename__ = "profile_photos"
    __table_args__ = {"schema": SCHEMA}

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey(f"{SCHEMA}.users.id", ondelete="CASCADE"), primary_key=True)
    content_type: Mapped[str] = mapped_column(Text)
    data: Mapped[bytes] = mapped_column(LargeBinary)
    size_bytes: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class GraphSyncOutbox(Base):
    """Written in the same transaction as a listing change; the graph sync worker applies it to Neo4j."""

    __tablename__ = "graph_sync_outbox"
    __table_args__ = {"schema": SCHEMA}

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    aggregate_type: Mapped[str] = mapped_column(Text, default="opportunity")
    aggregate_id: Mapped[uuid.UUID] = mapped_column(ForeignKey(f"{SCHEMA}.opportunities.id", ondelete="RESTRICT"))
    event_type: Mapped[str] = mapped_column(Text)  # opportunity.published / updated / hidden / blocked / closed
    payload: Mapped[Any] = mapped_column(Json, default=dict)
    status: Mapped[str] = mapped_column(Text, default="pending")  # pending, processing, processed, failed
    attempt_count: Mapped[int] = mapped_column(Integer, default=0)
    last_error: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


# ---------- Reference data (002) ----------

class FieldOfStudy(Base):
    __tablename__ = "fields_of_study"
    __table_args__ = {"schema": SCHEMA}

    code: Mapped[str] = mapped_column(Text, primary_key=True)
    name: Mapped[str] = mapped_column(Text, unique=True)
    parent_code: Mapped[str | None] = mapped_column(ForeignKey(f"{SCHEMA}.fields_of_study.code"))


class Area(Base):
    __tablename__ = "areas"
    __table_args__ = {"schema": SCHEMA}

    code: Mapped[str] = mapped_column(Text, primary_key=True)
    name: Mapped[str] = mapped_column(Text, unique=True)
    province: Mapped[str] = mapped_column(Text)


class Skill(Base):
    __tablename__ = "skills"
    __table_args__ = {"schema": SCHEMA}

    code: Mapped[str] = mapped_column(Text, primary_key=True)
    name: Mapped[str] = mapped_column(Text)


class Certificate(Base):
    __tablename__ = "certificates"
    __table_args__ = {"schema": SCHEMA}

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(Text, unique=True)
    provider: Mapped[str | None] = mapped_column(Text)
    is_free: Mapped[bool] = mapped_column(Boolean, default=True)
    cost_zar: Mapped[int] = mapped_column(Integer, default=0)
    duration_hours: Mapped[int | None] = mapped_column(Integer)
    url: Mapped[str | None] = mapped_column(Text)
    skills: Mapped[list[str]] = mapped_column(TextList, default=list)
