from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.audit import record_audit_log
from app.core.database import get_db
from app.core.security import get_current_user, require_role
from app.models import (
    Application,
    ApplicationHistory,
    Employer,
    ExternalTrackedApplication,
    Job,
    LiveVacancy,
    ProfessionalProfile,
    User,
)
from app.schemas.job import ApplicationCreateRequest, ApplicationStatusUpdateRequest
from app.services.live_providers.base import sanitize_plain_text, validate_http_url
from app.services.matching_engine import match_candidate_to_jobs
from app.services.profile_serializer import job_to_dict, profile_to_state

router = APIRouter(prefix="/applications", tags=["Application Tracking System"])

EXTERNAL_ALLOWED_STATUSES = {
    "Applied externally",
    "Following up",
    "Interview invited",
    "Offer received",
    "Withdrawn",
    "Not selected",
}


class ExternalApplicationCreateRequest(BaseModel):
    live_vacancy_id: Optional[int] = None
    external_title: str = Field(..., min_length=3, max_length=240)
    employer_name: str = Field(default="", max_length=200)
    country_iso: str = Field(default="UK", max_length=8)
    jurisdiction_code: str = Field(default="UK-NMC", max_length=32)
    external_url: str = Field(default="", max_length=512)
    source_provider: str = Field(default="External Portal", max_length=64)
    status: str = Field(default="Applied externally", max_length=40)
    notes: str = Field(default="", max_length=2000)


class ExternalApplicationUpdateRequest(BaseModel):
    status: str = Field(..., max_length=40)
    notes: Optional[str] = Field(default=None, max_length=2000)


def _serialize_external_application(item: ExternalTrackedApplication) -> Dict[str, Any]:
    return {
        "id": item.id,
        "live_vacancy_id": item.live_vacancy_id,
        "external_title": item.external_title,
        "employer_name": item.employer_name,
        "country_iso": item.country_iso,
        "jurisdiction_code": item.jurisdiction_code,
        "external_url": item.external_url,
        "source_provider": item.source_provider,
        "status": item.status,
        "notes": item.notes,
        "is_self_reported": True,
        "tracking_disclaimer": "Self-reported external application log — status updates are recorded by you, not confirmed by the external recruiter.",
        "applied_at": item.applied_at.isoformat() if item.applied_at else "",
        "updated_at": item.updated_at.isoformat() if item.updated_at else "",
    }


def _serialize_application(app_obj: Application) -> Dict[str, Any]:
    return {
        "id": app_obj.id,
        "job_id": app_obj.job_id,
        "job_title": app_obj.job.title if app_obj.job else "",
        "organization_name": app_obj.job.organization.name if app_obj.job and app_obj.job.organization else "",
        "country_iso": app_obj.job.country.iso_code if app_obj.job and app_obj.job.country else "",
        "jurisdiction_code": app_obj.job.jurisdiction.code if app_obj.job and app_obj.job.jurisdiction else "",
        "profile_id": app_obj.profile_id,
        "candidate_name": app_obj.profile.display_name if app_obj.profile else "",
        "candidate_specialization": app_obj.profile.specialization if app_obj.profile else "",
        "candidate_experience": app_obj.profile.years_experience if app_obj.profile else 0.0,
        "status": app_obj.status,
        "match_score_semantic": app_obj.match_score_semantic,
        "eligibility_status": app_obj.eligibility_status,
        "cover_note": app_obj.cover_note,
        "interview_scheduled_at": app_obj.interview_scheduled_at,
        "interview_notes": app_obj.interview_notes,
        "created_at": app_obj.created_at.isoformat() if app_obj.created_at else "",
        "updated_at": app_obj.updated_at.isoformat() if app_obj.updated_at else "",
        "history": [
            {
                "id": h.id,
                "from_status": h.from_status,
                "to_status": h.to_status,
                "note": h.note,
                "created_at": h.created_at.isoformat() if h.created_at else "",
            }
            for h in app_obj.history
        ],
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def apply_to_job(
    payload: ApplicationCreateRequest,
    request: Request,
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate profile not found.")
    job = db.query(Job).filter(Job.id == payload.job_id).first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vacancy not found.")
    if job.status != "open":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Vacancy is not accepting applications (status: " + job.status + ").")

    job_dict = job_to_dict(job)
    required_role = (job_dict.get("professional_role") or "Registered Nurse").strip()
    if required_role == "Registered Nurse" and (profile.profession or "").strip() != "Registered Nurse":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Applications for Registered Nurse positions require a confirmed Registered Nurse profile.",
        )

    existing = db.query(Application).filter(
        Application.job_id == job.id, Application.profile_id == profile.id
    ).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="You have already applied to this vacancy.")

    matches, _ = match_candidate_to_jobs(profile_to_state(profile), [job_dict], include_tfidf=False)
    eval_res = matches[0]

    app_obj = Application(
        job_id=job.id,
        profile_id=profile.id,
        status="Submitted",
        match_score_semantic=eval_res["semantic_score"],
        eligibility_status=eval_res["eligibility_status"],
        cover_note=payload.cover_note.strip(),
    )
    db.add(app_obj)
    db.flush()
    db.add(
        ApplicationHistory(
            application_id=app_obj.id,
            from_status=None,
            to_status="Submitted",
            changed_by_user_id=current_user.id,
            note="Application submitted by healthcare professional.",
        )
    )
    db.commit()
    db.refresh(app_obj)
    record_audit_log(
        db,
        action="APPLICATION_SUBMITTED",
        resource_type="application",
        resource_id=str(app_obj.id),
        user_id=current_user.id,
        details={"job_id": job.id},
        ip_address=request.client.host if request.client else "local",
    )
    return _serialize_application(app_obj)


@router.get("/me")
def list_my_applications(
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        return []
    apps = db.query(Application).filter(Application.profile_id == profile.id).order_by(Application.updated_at.desc()).all()
    return [_serialize_application(a) for a in apps]


@router.get("/employer")
def list_employer_applications(
    current_user: User = Depends(require_role("employer")),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    emp = db.query(Employer).filter(Employer.user_id == current_user.id).first()
    if not emp:
        return []
    q = (
        db.query(Application)
        .join(Job, Application.job_id == Job.id)
        .join(ProfessionalProfile, Application.profile_id == ProfessionalProfile.id)
        .filter(Job.organization_id == emp.organization_id)
    )
    if current_user.is_demo:
        # Prevent demo employer accounts from viewing applications submitted by real users
        q = q.filter(ProfessionalProfile.is_synthetic.is_(True))
    apps = q.order_by(Application.updated_at.desc()).all()
    return [_serialize_application(a) for a in apps]


@router.get("/external")
def list_external_tracked_applications(
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        return []
    rows = (
        db.query(ExternalTrackedApplication)
        .filter(ExternalTrackedApplication.profile_id == profile.id)
        .order_by(ExternalTrackedApplication.updated_at.desc())
        .all()
    )
    return [_serialize_external_application(r) for r in rows]


@router.post("/external", status_code=status.HTTP_201_CREATED)
def record_external_application(
    payload: ExternalApplicationCreateRequest,
    request: Request,
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate profile not found.")

    clean_status = payload.status if payload.status in EXTERNAL_ALLOWED_STATUSES else "Applied externally"
    safe_url = validate_http_url(payload.external_url) if payload.external_url.strip() else ""
    if payload.external_url.strip() and not safe_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="External job link must start with http:// or https://.",
        )

    if payload.live_vacancy_id:
        lv = db.query(LiveVacancy).filter(LiveVacancy.id == payload.live_vacancy_id).first()
        if not lv:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Referenced live vacancy not found.")
        existing = (
            db.query(ExternalTrackedApplication)
            .filter(
                ExternalTrackedApplication.profile_id == profile.id,
                ExternalTrackedApplication.live_vacancy_id == payload.live_vacancy_id,
            )
            .first()
        )
        if existing:
            return _serialize_external_application(existing)

    row = ExternalTrackedApplication(
        profile_id=profile.id,
        live_vacancy_id=payload.live_vacancy_id,
        external_title=sanitize_plain_text(payload.external_title, max_len=240),
        employer_name=sanitize_plain_text(payload.employer_name, max_len=200),
        country_iso=payload.country_iso.strip().upper()[:8] or "UK",
        jurisdiction_code=payload.jurisdiction_code.strip().upper()[:32] or "UK-NMC",
        external_url=safe_url,
        source_provider=sanitize_plain_text(payload.source_provider, max_len=64) or "External Portal",
        status=clean_status,
        notes=sanitize_plain_text(payload.notes, max_len=1600),
        is_self_reported=True,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    record_audit_log(
        db,
        action="EXTERNAL_APPLICATION_LOGGED",
        resource_type="external_application",
        resource_id=str(row.id),
        user_id=current_user.id,
        details={"source_provider": row.source_provider},
        ip_address=request.client.host if request.client else "local",
    )
    return _serialize_external_application(row)


@router.patch("/external/{ext_app_id}")
def update_external_application(
    ext_app_id: int,
    payload: ExternalApplicationUpdateRequest,
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    row = db.query(ExternalTrackedApplication).filter(ExternalTrackedApplication.id == ext_app_id).first()
    if not row or not profile or row.profile_id != profile.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tracked external application not found.")
    if payload.status not in EXTERNAL_ALLOWED_STATUSES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported status value.")
    row.status = payload.status
    if payload.notes is not None:
        row.notes = sanitize_plain_text(payload.notes, max_len=1600)
    db.commit()
    db.refresh(row)
    return _serialize_external_application(row)


@router.delete("/external/{ext_app_id}", status_code=status.HTTP_200_OK)
def delete_external_application(
    ext_app_id: int,
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    row = db.query(ExternalTrackedApplication).filter(ExternalTrackedApplication.id == ext_app_id).first()
    if not row or not profile or row.profile_id != profile.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tracked external application not found.")
    db.delete(row)
    db.commit()
    return {"status": "deleted", "id": ext_app_id}


@router.get("/{application_id}")
def get_application_detail(
    application_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    app_obj = db.query(Application).filter(Application.id == application_id).first()
    if not app_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    role = current_user.role.name
    if role == "candidate":
        if not current_user.profile or app_obj.profile_id != current_user.profile.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unauthorized access to another candidate's application.")
    elif role == "employer":
        emp = db.query(Employer).filter(Employer.user_id == current_user.id).first()
        if not emp or not app_obj.job or app_obj.job.organization_id != emp.organization_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unauthorized access to another organization's application.")
        if current_user.is_demo and app_obj.profile and not app_obj.profile.is_synthetic:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Demo employer accounts cannot access real candidate applications.")
    elif role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")

    return _serialize_application(app_obj)


@router.patch("/{application_id}/status")
def update_application_status(
    application_id: int,
    payload: ApplicationStatusUpdateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    app_obj = db.query(Application).filter(Application.id == application_id).first()
    if not app_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    role = current_user.role.name
    if role == "candidate":
        if not current_user.profile or app_obj.profile_id != current_user.profile.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot modify another candidate's application.")
        if payload.status not in {"Withdrawn", "Accepted"}:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Candidates may only withdraw an application or accept an issued offer.",
            )
        if payload.status == "Accepted" and app_obj.status != "Offer issued":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Can only accept an application after an offer has been issued.",
            )
    elif role == "employer":
        emp = db.query(Employer).filter(Employer.user_id == current_user.id).first()
        if not emp or not app_obj.job or app_obj.job.organization_id != emp.organization_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot manage another organization's application.")
        if current_user.is_demo and app_obj.profile and not app_obj.profile.is_synthetic:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Demo accounts cannot modify real candidate applications.")
    elif role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")

    prev = app_obj.status
    app_obj.status = payload.status
    if payload.interview_scheduled_at is not None:
        app_obj.interview_scheduled_at = payload.interview_scheduled_at
    if payload.interview_notes is not None:
        app_obj.interview_notes = payload.interview_notes

    db.add(
        ApplicationHistory(
            application_id=app_obj.id,
            from_status=prev,
            to_status=payload.status,
            changed_by_user_id=current_user.id,
            note=payload.note.strip() or f"Status updated from {prev} to {payload.status}.",
        )
    )
    db.commit()
    db.refresh(app_obj)
    record_audit_log(
        db,
        action="APPLICATION_STATUS_UPDATED",
        resource_type="application",
        resource_id=str(app_obj.id),
        user_id=current_user.id,
        details={"from": prev, "to": payload.status},
        ip_address=request.client.host if request.client else "local",
    )
    return _serialize_application(app_obj)
