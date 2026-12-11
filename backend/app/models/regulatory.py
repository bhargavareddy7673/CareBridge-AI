from sqlalchemy import Boolean, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Country(Base):
    __tablename__ = "countries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    iso_code: Mapped[str] = mapped_column(String(8), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    who_safeguard_listed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    who_safeguard_2023: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    who_safeguard_2026: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    who_region: Mapped[str] = mapped_column(String(64), default="", nullable=False)
    workforce_density_per_10k: Mapped[float | None] = mapped_column(Float, nullable=True)
    physicians_per_10k: Mapped[float | None] = mapped_column(Float, nullable=True)
    workforce_stats_year: Mapped[str | None] = mapped_column(String(16), nullable=True)
    workforce_source_label: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    uhc_index: Mapped[float | None] = mapped_column(Float, nullable=True)
    data_source_url: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    review_date: Mapped[str] = mapped_column(String(32), default="2026-12-08", nullable=False)

    jurisdictions: Mapped[list["Jurisdiction"]] = relationship("Jurisdiction", back_populates="country")


class Jurisdiction(Base):
    __tablename__ = "jurisdictions"
    __table_args__ = (UniqueConstraint("country_id", "code", name="uq_jurisdiction_country_code"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    country_id: Mapped[int] = mapped_column(ForeignKey("countries.id"), nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)

    country: Mapped["Country"] = relationship("Country", back_populates="jurisdictions", lazy="joined")
    authorities: Mapped[list["RegulatoryAuthority"]] = relationship("RegulatoryAuthority", back_populates="jurisdiction")


class RegulatoryAuthority(Base):
    __tablename__ = "regulatory_authorities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    jurisdiction_id: Mapped[int] = mapped_column(ForeignKey("jurisdictions.id"), nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    official_url: Mapped[str] = mapped_column(String(512), nullable=False)

    jurisdiction: Mapped["Jurisdiction"] = relationship("Jurisdiction", back_populates="authorities", lazy="joined")
    requirements: Mapped[list["RegulatoryRequirement"]] = relationship(
        "RegulatoryRequirement", back_populates="authority"
    )


class RegulatoryRequirement(Base):
    __tablename__ = "regulatory_requirements"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    authority_id: Mapped[int] = mapped_column(ForeignKey("regulatory_authorities.id"), nullable=False, index=True)
    profession: Mapped[str] = mapped_column(String(64), default="Registered Nurse", nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    prerequisite_codes_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    alternative_group: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_mandatory: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    official_fee_display: Mapped[str] = mapped_column(String(128), default="Unknown", nullable=False)
    estimated_cost_usd: Mapped[float | None] = mapped_column(Float, nullable=True)
    estimated_weeks: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="verified", nullable=False)
    source_url: Mapped[str] = mapped_column(String(512), nullable=False)
    review_date: Mapped[str] = mapped_column(String(32), default="2026-12-08", nullable=False)
    uncertainty_notes: Mapped[str] = mapped_column(Text, default="", nullable=False)

    authority: Mapped["RegulatoryAuthority"] = relationship(
        "RegulatoryAuthority", back_populates="requirements", lazy="joined"
    )
    sources: Mapped[list["RequirementSource"]] = relationship(
        "RequirementSource", back_populates="requirement", cascade="all, delete-orphan"
    )


class RequirementSource(Base):
    __tablename__ = "requirement_sources"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    requirement_id: Mapped[int] = mapped_column(ForeignKey("regulatory_requirements.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    url: Mapped[str] = mapped_column(String(512), nullable=False)
    authority_name: Mapped[str] = mapped_column(String(200), nullable=False)
    review_date: Mapped[str] = mapped_column(String(32), nullable=False)

    requirement: Mapped["RegulatoryRequirement"] = relationship("RegulatoryRequirement", back_populates="sources")
