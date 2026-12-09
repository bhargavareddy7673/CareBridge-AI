from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Skill(Base):
    __tablename__ = "skills"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(64), default="Clinical", nullable=False)


class ProfessionalProfile(Base):
    __tablename__ = "professional_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=True)
    display_name: Mapped[str] = mapped_column(String(160), nullable=False, default="Registered Nurse")
    nationality_country_id: Mapped[int | None] = mapped_column(ForeignKey("countries.id"), nullable=True)
    current_country_id: Mapped[int | None] = mapped_column(ForeignKey("countries.id"), nullable=True)
    profession: Mapped[str] = mapped_column(String(80), default="Registered Nurse", nullable=False, index=True)
    years_experience: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    specialization: Mapped[str] = mapped_column(String(120), default="General Nursing", nullable=False)
    summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    budget_usd: Mapped[float] = mapped_column(Float, default=3000.0, nullable=False)
    available_weeks: Mapped[int] = mapped_column(Integer, default=36, nullable=False)
    preferred_countries_json: Mapped[str] = mapped_column(Text, default='["UK","DE","AE"]', nullable=False)
    language_proficiency_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    exam_status_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    registration_status_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    resume_raw_text: Mapped[str] = mapped_column(Text, default="", nullable=False)
    resume_extracted_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    resume_reviewed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user: Mapped["User | None"] = relationship("User", back_populates="profile")
    nationality_country: Mapped["Country | None"] = relationship("Country", foreign_keys=[nationality_country_id], lazy="joined")
    current_country: Mapped["Country | None"] = relationship("Country", foreign_keys=[current_country_id], lazy="joined")
    skills: Mapped[list["ProfessionalSkill"]] = relationship(
        "ProfessionalSkill", back_populates="profile", cascade="all, delete-orphan"
    )
    qualifications: Mapped[list["Qualification"]] = relationship(
        "Qualification", back_populates="profile", cascade="all, delete-orphan"
    )
    certifications: Mapped[list["Certification"]] = relationship(
        "Certification", back_populates="profile", cascade="all, delete-orphan"
    )
    experiences: Mapped[list["Experience"]] = relationship(
        "Experience", back_populates="profile", cascade="all, delete-orphan"
    )
    applications: Mapped[list["Application"]] = relationship(
        "Application", back_populates="profile", cascade="all, delete-orphan"
    )
    saved_jobs: Mapped[list["SavedJob"]] = relationship(
        "SavedJob", back_populates="profile", cascade="all, delete-orphan"
    )
    credentials: Mapped[list["Credential"]] = relationship(
        "Credential", back_populates="profile", cascade="all, delete-orphan"
    )
    digital_twin: Mapped["CareerDigitalTwin | None"] = relationship(
        "CareerDigitalTwin", back_populates="profile", uselist=False, cascade="all, delete-orphan"
    )


class ProfessionalSkill(Base):
    __tablename__ = "professional_skills"
    __table_args__ = (UniqueConstraint("profile_id", "skill_id", name="uq_profile_skill"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    profile_id: Mapped[int] = mapped_column(ForeignKey("professional_profiles.id", ondelete="CASCADE"), nullable=False)
    skill_id: Mapped[int] = mapped_column(ForeignKey("skills.id"), nullable=False)
    proficiency_level: Mapped[str] = mapped_column(String(32), default="Proficient", nullable=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    source: Mapped[str] = mapped_column(String(32), default="user_entered", nullable=False)

    profile: Mapped["ProfessionalProfile"] = relationship("ProfessionalProfile", back_populates="skills")
    skill: Mapped["Skill"] = relationship("Skill", lazy="joined")


class Qualification(Base):
    __tablename__ = "qualifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    profile_id: Mapped[int] = mapped_column(ForeignKey("professional_profiles.id", ondelete="CASCADE"), nullable=False)
    degree_title: Mapped[str] = mapped_column(String(160), nullable=False)
    institution: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    country: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    completion_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    duration_years: Mapped[float] = mapped_column(Float, default=4.0, nullable=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    profile: Mapped["ProfessionalProfile"] = relationship("ProfessionalProfile", back_populates="qualifications")


class Certification(Base):
    __tablename__ = "certifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    profile_id: Mapped[int] = mapped_column(ForeignKey("professional_profiles.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    issuing_body: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    issue_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    expiry_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    profile: Mapped["ProfessionalProfile"] = relationship("ProfessionalProfile", back_populates="certifications")


class Experience(Base):
    __tablename__ = "experiences"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    profile_id: Mapped[int] = mapped_column(ForeignKey("professional_profiles.id", ondelete="CASCADE"), nullable=False)
    job_title: Mapped[str] = mapped_column(String(160), nullable=False)
    facility_name: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    country: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    specialty: Mapped[str] = mapped_column(String(120), default="General Nursing", nullable=False)
    start_date: Mapped[str] = mapped_column(String(32), default="", nullable=False)
    end_date: Mapped[str] = mapped_column(String(32), default="Present", nullable=False)
    years_duration: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    profile: Mapped["ProfessionalProfile"] = relationship("ProfessionalProfile", back_populates="experiences")
