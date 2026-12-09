from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class SkillInput(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    proficiency_level: str = Field(default="Proficient", max_length=32)


class QualificationInput(BaseModel):
    degree_title: str = Field(min_length=1, max_length=160)
    institution: str = Field(default="", max_length=200)
    country: str = Field(default="", max_length=80)
    completion_year: Optional[int] = Field(default=None, ge=1960, le=2035)
    duration_years: float = Field(default=4.0, ge=0.5, le=10.0)


class CertificationInput(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    issuing_body: str = Field(default="", max_length=160)
    issue_year: Optional[int] = Field(default=None, ge=1970, le=2035)


class ExperienceInput(BaseModel):
    job_title: str = Field(min_length=1, max_length=160)
    facility_name: str = Field(default="", max_length=200)
    country: str = Field(default="", max_length=80)
    specialty: str = Field(default="General Nursing", max_length=120)
    start_date: str = Field(default="", max_length=32)
    end_date: str = Field(default="Present", max_length=32)
    years_duration: float = Field(default=1.0, ge=0.0, le=60.0)


class ProfileUpdateRequest(BaseModel):
    display_name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    nationality_iso: Optional[str] = Field(default=None, max_length=8)
    current_country_iso: Optional[str] = Field(default=None, max_length=8)
    profession: Optional[str] = Field(default=None, max_length=80)
    years_experience: Optional[float] = Field(default=None, ge=0.0, le=60.0)
    specialization: Optional[str] = Field(default=None, max_length=120)
    summary: Optional[str] = Field(default=None, max_length=4000)
    budget_usd: Optional[float] = Field(default=None, ge=0.0, le=500000.0)
    available_weeks: Optional[int] = Field(default=None, ge=1, le=520)
    preferred_countries: Optional[List[str]] = None
    language_proficiency: Optional[Dict[str, Any]] = None
    exam_status: Optional[Dict[str, Any]] = None
    registration_status: Optional[Dict[str, Any]] = None
    skills: Optional[List[str]] = None
    qualifications: Optional[List[QualificationInput]] = None
    certifications: Optional[List[CertificationInput]] = None
    experiences: Optional[List[ExperienceInput]] = None
    mark_resume_reviewed: Optional[bool] = None
