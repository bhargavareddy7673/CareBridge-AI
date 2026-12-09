from datetime import datetime, timezone
from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Application(Base):
    __tablename__ = "applications"
    __table_args__ = (UniqueConstraint("job_id", "profile_id", name="uq_application_job_profile"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    profile_id: Mapped[int] = mapped_column(
        ForeignKey("professional_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(String(40), default="Submitted", nullable=False, index=True)
    match_score_semantic: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    eligibility_status: Mapped[str] = mapped_column(String(40), default="UNKNOWN", nullable=False)
    cover_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    interview_scheduled_at: Mapped[str | None] = mapped_column(String(64), nullable=True)
    interview_notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    job: Mapped["Job"] = relationship("Job", back_populates="applications", lazy="joined")
    profile: Mapped["ProfessionalProfile"] = relationship("ProfessionalProfile", back_populates="applications", lazy="joined")
    history: Mapped[list["ApplicationHistory"]] = relationship(
        "ApplicationHistory", back_populates="application", cascade="all, delete-orphan", order_by="ApplicationHistory.created_at"
    )


class ApplicationHistory(Base):
    __tablename__ = "application_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    application_id: Mapped[int] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), nullable=False, index=True)
    from_status: Mapped[str | None] = mapped_column(String(40), nullable=True)
    to_status: Mapped[str] = mapped_column(String(40), nullable=False)
    changed_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    application: Mapped["Application"] = relationship("Application", back_populates="history")


class SavedJob(Base):
    """Persists vacancies bookmarked by a healthcare professional."""

    __tablename__ = "saved_jobs"
    __table_args__ = (UniqueConstraint("profile_id", "job_id", name="uq_saved_job_profile"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    profile_id: Mapped[int] = mapped_column(
        ForeignKey("professional_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    profile: Mapped["ProfessionalProfile"] = relationship("ProfessionalProfile", back_populates="saved_jobs")
    job: Mapped["Job"] = relationship("Job", lazy="joined")
