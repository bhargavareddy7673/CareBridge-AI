from typing import List, Literal, Optional

from pydantic import BaseModel, Field


APPLICATION_STATUSES = [
    "Submitted",
    "Under review",
    "Shortlisted",
    "Interview scheduled",
    "Interview completed",
    "Offer issued",
    "Accepted",
    "Rejected",
    "Withdrawn",
]


class OrganizationUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    org_type: Optional[str] = Field(default=None, max_length=80)
    registration_number: Optional[str] = Field(default=None, max_length=80)
    website: Optional[str] = Field(default=None, max_length=255)
    contact_email: Optional[str] = Field(default=None, max_length=255)
    country_iso: Optional[str] = Field(default=None, max_length=8)
    jurisdiction_code: Optional[str] = Field(default=None, max_length=32)


class JobCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    country_iso: str = Field(min_length=2, max_length=8)
    jurisdiction_code: Optional[str] = Field(default=None, max_length=32)
    specialty: str = Field(default="General Nursing", max_length=120)
    description: str = Field(min_length=20, max_length=6000)
    min_experience_years: float = Field(default=0.0, ge=0.0, le=30.0)
    required_language: str = Field(default="", max_length=120)
    required_license: str = Field(default="", max_length=120)
    salary_range: str = Field(default="Competitive", max_length=120)
    visa_sponsorship: bool = True
    relocation_support: bool = False
    mandatory_requirements: List[str] = Field(default_factory=list)
    desired_skills: List[str] = Field(default_factory=list)


class JobUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=200)
    specialty: Optional[str] = Field(default=None, max_length=120)
    description: Optional[str] = Field(default=None, min_length=20, max_length=6000)
    min_experience_years: Optional[float] = Field(default=None, ge=0.0, le=30.0)
    required_language: Optional[str] = Field(default=None, max_length=120)
    required_license: Optional[str] = Field(default=None, max_length=120)
    salary_range: Optional[str] = Field(default=None, max_length=120)
    status: Optional[Literal["open", "paused", "closed", "flagged"]] = None


class ApplicationCreateRequest(BaseModel):
    job_id: int
    cover_note: str = Field(default="", max_length=2000)


class ApplicationStatusUpdateRequest(BaseModel):
    status: Literal[
        "Submitted",
        "Under review",
        "Shortlisted",
        "Interview scheduled",
        "Interview completed",
        "Offer issued",
        "Accepted",
        "Rejected",
        "Withdrawn",
    ]
    note: str = Field(default="", max_length=1000)
    interview_scheduled_at: Optional[str] = Field(default=None, max_length=64)
    interview_notes: Optional[str] = Field(default=None, max_length=2000)
