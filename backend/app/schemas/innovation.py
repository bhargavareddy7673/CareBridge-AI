from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class TwinSimulationMutations(BaseModel):
    add_years_experience: float = Field(default=0.0, ge=0.0, le=30.0)
    language_override: Optional[Dict[str, Any]] = None
    pass_exams: List[str] = Field(default_factory=list)
    obtain_registrations: List[str] = Field(default_factory=list)
    add_skills: List[str] = Field(default_factory=list)
    add_specialization: Optional[str] = Field(default=None, max_length=120)
    budget_usd: Optional[float] = Field(default=None, ge=0.0, le=500000.0)
    available_weeks: Optional[int] = Field(default=None, ge=1, le=520)
    target_country_code: Literal["UK", "DE", "AE"] = "UK"
    target_jurisdiction_code: Optional[str] = None
    germany_route_preference: Literal["auto", "kennis", "adaptation"] = "auto"
    uk_english_preference: Literal["auto", "ielts", "oet"] = "auto"


class SaveScenarioRequest(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    mutations: TwinSimulationMutations


class PathwayOptimizeRequest(BaseModel):
    target_country_code: Literal["UK", "DE", "AE"] = "UK"
    target_jurisdiction_code: Optional[str] = None
    budget_usd: Optional[float] = Field(default=None, ge=0.0, le=500000.0)
    available_weeks: Optional[int] = Field(default=None, ge=1, le=520)
    completed_codes: Optional[List[str]] = None


class CredentialReviewRequest(BaseModel):
    new_status: Literal[
        "Pending review",
        "Additional evidence requested",
        "Reviewed",
        "Externally verified",
        "Rejected",
    ]
    comment: str = Field(min_length=3, max_length=1000)
    external_reference: str = Field(default="", max_length=200)


class AssistantQueryRequest(BaseModel):
    question: str = Field(min_length=3, max_length=1000)
    top_k: int = Field(default=3, ge=1, le=8)


class WorkforceSimulationRequest(BaseModel):
    target_country_code: Literal["UK", "DE", "AE"] = "UK"
    target_jurisdiction_code: Optional[str] = None
    specialty_filter: Optional[str] = None
    assume_language_training: bool = False
    assume_exam_prep_sponsorship: bool = False
    use_synthetic_pool: bool = True
    max_candidates: int = Field(default=250, ge=10, le=500)


class RegulatoryUpdateRequest(BaseModel):
    status: Optional[Literal["verified", "conditional", "unknown_awaiting_review"]] = None
    official_fee_display: Optional[str] = Field(default=None, max_length=128)
    estimated_cost_usd: Optional[float] = Field(default=None, ge=0.0)
    estimated_weeks: Optional[int] = Field(default=None, ge=1)
    uncertainty_notes: Optional[str] = Field(default=None, max_length=1000)
    review_date: Optional[str] = Field(default=None, max_length=32)


class OrgVerificationRequest(BaseModel):
    verification_status: Literal["verified", "pending", "rejected"]
    verification_notes: str = Field(default="", max_length=1000)
