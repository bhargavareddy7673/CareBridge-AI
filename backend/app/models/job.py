from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Organization(Base):
    __tablename__ = "organizations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False, index=True)
    country_id: Mapped[int] = mapped_column(ForeignKey("countries.id"), nullable=False)
    jurisdiction_id: Mapped[int | None] = mapped_column(ForeignKey("jurisdictions.id"), nullable=True)
    org_type: Mapped[str] = mapped_column(String(80), default="Hospital", nullable=False)
    registration_number: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    website: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    contact_email: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    verification_status: Mapped[str] = mapped_column(String(32), default="pending", nullable=False)
    verification_notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    country: Mapped["Country"] = relationship("Country", lazy="joined")
    jurisdiction: Mapped["Jurisdiction | None"] = relationship("Jurisdiction", lazy="joined")
    employers: Mapped[list["Employer"]] = relationship("Employer", back_populates="organization")
    jobs: Mapped[list["Job"]] = relationship("Job", back_populates="organization")


class Employer(Base):
    __tablename__ = "employers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    organization_id: Mapped[int] = mapped_column(ForeignKey("organizations.id"), nullable=False)
    job_title: Mapped[str] = mapped_column(String(120), default="Healthcare Recruiter", nullable=False)

    user: Mapped["User"] = relationship("User", back_populates="employer")
    organization: Mapped["Organization"] = relationship("Organization", back_populates="employers", lazy="joined")


class Job(Base):
    __tablename__ = "jobs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    organization_id: Mapped[int] = mapped_column(ForeignKey("organizations.id"), nullable=False, index=True)
    employer_id: Mapped[int | None] = mapped_column(ForeignKey("employers.id"), nullable=True)
    country_id: Mapped[int] = mapped_column(ForeignKey("countries.id"), nullable=False, index=True)
    jurisdiction_id: Mapped[int | None] = mapped_column(ForeignKey("jurisdictions.id"), nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False, index=True)
    specialty: Mapped[str] = mapped_column(String(120), default="General Nursing", nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    min_experience_years: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    required_language: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    required_license: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    salary_range: Mapped[str] = mapped_column(String(120), default="Undisclosed", nullable=False)
    visa_sponsorship: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    relocation_support: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="open", nullable=False, index=True)
    fraud_risk_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    fraud_risk_level: Mapped[str] = mapped_column(String(24), default="low", nullable=False)
    fraud_flags_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    organization: Mapped["Organization"] = relationship("Organization", back_populates="jobs", lazy="joined")
    country: Mapped["Country"] = relationship("Country", lazy="joined")
    jurisdiction: Mapped["Jurisdiction | None"] = relationship("Jurisdiction", lazy="joined")
    requirements: Mapped[list["JobRequirement"]] = relationship(
        "JobRequirement", back_populates="job", cascade="all, delete-orphan", lazy="joined"
    )
    applications: Mapped[list["Application"]] = relationship(
        "Application", back_populates="job", cascade="all, delete-orphan"
    )


class JobRequirement(Base):
    __tablename__ = "job_requirements"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    requirement_type: Mapped[str] = mapped_column(String(64), nullable=False)
    requirement_value: Mapped[str] = mapped_column(String(160), nullable=False)
    is_mandatory: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    job: Mapped["Job"] = relationship("Job", back_populates="requirements")
