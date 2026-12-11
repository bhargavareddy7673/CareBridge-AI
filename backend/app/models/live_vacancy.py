from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class LiveVacancy(Base):
    """Cached external vacancy normalized strictly from authorised feeds and APIs."""

    __tablename__ = "live_vacancies"
    __table_args__ = (UniqueConstraint("provider", "external_id", name="uq_live_vacancy_provider_ext_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    provider: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    external_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(240), nullable=False, index=True)
    healthcare_role: Mapped[str] = mapped_column(String(80), default="Registered Nurse", nullable=False, index=True)
    specialty: Mapped[str] = mapped_column(String(120), default="General Nursing", nullable=False, index=True)
    employer_name: Mapped[str] = mapped_column(String(200), default="Healthcare Employer", nullable=False)
    country_iso: Mapped[str] = mapped_column(String(8), nullable=False, index=True)
    country_name: Mapped[str] = mapped_column(String(120), nullable=False)
    jurisdiction_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    city_region: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    description_excerpt: Mapped[str] = mapped_column(Text, default="", nullable=False)
    required_skills_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    min_experience_years: Mapped[float | None] = mapped_column(Float, nullable=True)
    required_language: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    required_license: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    salary_display: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    salary_min: Mapped[float | None] = mapped_column(Float, nullable=True)
    salary_max: Mapped[float | None] = mapped_column(Float, nullable=True)
    salary_currency: Mapped[str | None] = mapped_column(String(8), nullable=True)
    salary_period: Mapped[str | None] = mapped_column(String(16), nullable=True)
    salary_is_provider_estimated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    employment_type: Mapped[str] = mapped_column(String(64), default="", nullable=False)
    visa_sponsorship_status: Mapped[str] = mapped_column(String(32), default="unknown", nullable=False)
    posted_at: Mapped[str | None] = mapped_column(String(64), nullable=True)
    closing_at: Mapped[str | None] = mapped_column(String(64), nullable=True)
    source_url: Mapped[str] = mapped_column(String(512), nullable=False)
    apply_url: Mapped[str] = mapped_column(String(512), nullable=False)
    attribution_text: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    attribution_url: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="active", nullable=False, index=True)
    content_hash: Mapped[str] = mapped_column(String(64), default="", nullable=False, index=True)
    first_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    last_checked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class LiveProviderState(Base):
    """Tracks sync cadence, quota counts, and health per external vacancy source."""

    __tablename__ = "live_provider_states"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    provider_key: Mapped[str] = mapped_column(String(48), unique=True, nullable=False, index=True)
    display_name: Mapped[str] = mapped_column(String(160), nullable=False)
    country_coverage: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    is_configured: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    attribution_text: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    attribution_url: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    last_attempt_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_success_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_status: Mapped[str] = mapped_column(String(32), default="not_configured", nullable=False)
    last_error: Mapped[str] = mapped_column(Text, default="", nullable=False)
    active_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    daily_requests_used: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    daily_quota_limit: Mapped[int | None] = mapped_column(Integer, nullable=True)
    quota_reset_date: Mapped[str] = mapped_column(String(16), default="", nullable=False)


class SavedLiveJob(Base):
    """Persists external live vacancies bookmarked by a healthcare professional."""

    __tablename__ = "saved_live_jobs"
    __table_args__ = (UniqueConstraint("profile_id", "live_vacancy_id", name="uq_saved_live_job_profile"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    profile_id: Mapped[int] = mapped_column(
        ForeignKey("professional_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    live_vacancy_id: Mapped[int] = mapped_column(
        ForeignKey("live_vacancies.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    live_vacancy: Mapped["LiveVacancy"] = relationship("LiveVacancy", lazy="joined")


class ExternalTrackedApplication(Base):
    """
    Manual candidate log for applications submitted on external hospital/official portals.
    Strictly flagged as self-reported so it is never confused with recruiter-verified updates.
    """

    __tablename__ = "external_tracked_applications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    profile_id: Mapped[int] = mapped_column(
        ForeignKey("professional_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    live_vacancy_id: Mapped[int | None] = mapped_column(
        ForeignKey("live_vacancies.id", ondelete="SET NULL"), nullable=True, index=True
    )
    external_title: Mapped[str] = mapped_column(String(240), nullable=False)
    employer_name: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    country_iso: Mapped[str] = mapped_column(String(8), default="UK", nullable=False)
    jurisdiction_code: Mapped[str] = mapped_column(String(32), default="UK-NMC", nullable=False)
    external_url: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    source_provider: Mapped[str] = mapped_column(String(64), default="External Portal", nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="Applied externally", nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    is_self_reported: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    applied_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
