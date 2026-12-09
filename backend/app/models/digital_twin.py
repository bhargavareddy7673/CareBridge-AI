from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class CareerDigitalTwin(Base):
    __tablename__ = "career_digital_twins"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    profile_id: Mapped[int] = mapped_column(
        ForeignKey("professional_profiles.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    active_state_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    last_simulated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    profile: Mapped["ProfessionalProfile"] = relationship("ProfessionalProfile", back_populates="digital_twin")
    scenarios: Mapped[list["CareerScenario"]] = relationship(
        "CareerScenario", back_populates="twin", cascade="all, delete-orphan", order_by="CareerScenario.created_at.desc()"
    )


class CareerScenario(Base):
    __tablename__ = "career_scenarios"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    twin_id: Mapped[int] = mapped_column(ForeignKey("career_digital_twins.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    target_country_code: Mapped[str] = mapped_column(String(8), nullable=False)
    target_jurisdiction_code: Mapped[str] = mapped_column(String(32), nullable=False)
    mutations_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    baseline_snapshot_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    simulated_snapshot_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    pathway_summary_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    twin: Mapped["CareerDigitalTwin"] = relationship("CareerDigitalTwin", back_populates="scenarios")
    steps: Mapped[list["PathwayStep"]] = relationship(
        "PathwayStep", back_populates="scenario", cascade="all, delete-orphan", order_by="PathwayStep.step_order"
    )


class PathwayStep(Base):
    __tablename__ = "pathway_steps"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    scenario_id: Mapped[int] = mapped_column(ForeignKey("career_scenarios.id", ondelete="CASCADE"), nullable=False, index=True)
    step_order: Mapped[int] = mapped_column(Integer, nullable=False)
    requirement_code: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="pending", nullable=False)
    estimated_cost_usd: Mapped[float | None] = mapped_column(Float, nullable=True)
    estimated_weeks: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_optional: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    scenario: Mapped["CareerScenario"] = relationship("CareerScenario", back_populates="steps")
