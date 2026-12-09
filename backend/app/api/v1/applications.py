from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.audit import record_audit_log
from app.core.database import get_db
from app.core.security import get_current_user, require_role
from app.models import (
    Application,
    ApplicationHistory,
    Employer,
    Job,
    ProfessionalProfile,
    User,
)
from app.schemas.job import ApplicationCreateRequest, ApplicationStatusUpdateRequest
from app.services.matching_engine import match_candidate_to_jobs
from app.services.profile_serializer import job_to_dict, profile_to_state

router = APIRouter(prefix="/applications", tags=["Application Tracking System"])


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

    existing = db.query(Application).filter(
        Application.job_id == job.id, Application.profile_id == profile.id
    ).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="You have already applied to this vacancy.")

    matches, _ = match_candidate_to_jobs(profile_to_state(profile), [job_to_dict(job)], include_tfidf=False)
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
