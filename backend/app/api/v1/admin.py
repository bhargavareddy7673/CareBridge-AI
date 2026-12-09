import json
from pathlib import Path
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.audit import record_audit_log
from app.core.database import get_db
from app.core.security import require_role
from app.models import (
    Application,
    AuditLog,
    Credential,
    CredentialReview,
    Job,
    Organization,
    ProfessionalProfile,
    RegulatoryRequirement,
    User,
)
from app.schemas.innovation import (
    CredentialReviewRequest,
    OrgVerificationRequest,
    RegulatoryUpdateRequest,
)
from app.services.profile_serializer import job_to_dict

router = APIRouter(prefix="/admin", tags=["Administrator Governance & Evaluation"])

EVAL_REPORT_PATH = Path(__file__).resolve().parents[3] / "data" / "generated" / "eval_report.json"


@router.get("/overview")
def get_admin_overview(
    current_user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    return {
        "users_total": db.query(User).count(),
        "profiles_total": db.query(ProfessionalProfile).count(),
        "profiles_synthetic": db.query(ProfessionalProfile).filter(ProfessionalProfile.is_synthetic.is_(True)).count(),
        "organizations_total": db.query(Organization).count(),
        "organizations_pending": db.query(Organization).filter(Organization.verification_status == "pending").count(),
        "jobs_total": db.query(Job).count(),
        "jobs_flagged": db.query(Job).filter((Job.status == "flagged") | (Job.fraud_risk_level == "high")).count(),
        "applications_total": db.query(Application).count(),
        "credentials_pending": db.query(Credential).filter(Credential.status.in_(["Submitted", "Pending review"])).count(),
        "regulatory_nodes_total": db.query(RegulatoryRequirement).count(),
        "audit_logs_total": db.query(AuditLog).count(),
    }


@router.get("/users")
def list_users(
    current_user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    q = db.query(User)
    if current_user.is_demo:
        q = q.filter(User.is_demo.is_(True))
    users = q.order_by(User.id.asc()).limit(100).all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "full_name": u.full_name,
            "role": u.role.name if u.role else "",
            "is_active": u.is_active,
            "is_demo": u.is_demo,
            "created_at": u.created_at.isoformat(),
        }
        for u in users
    ]


@router.patch("/users/{user_id}/active")
def toggle_user_active(
    user_id: int,
    is_active: bool,
    request: Request,
    current_user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if current_user.is_demo and not u.is_demo:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Demo administrators cannot modify non-demo users.")
    if u.id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot deactivate your own admin session.")
    u.is_active = is_active
    db.commit()
    record_audit_log(
        db,
        action="ADMIN_USER_STATUS_CHANGED",
        resource_type="user",
        resource_id=str(u.id),
        user_id=current_user.id,
        details={"is_active": is_active},
        ip_address=request.client.host if request.client else "local",
    )
    return {"id": u.id, "is_active": u.is_active}


@router.get("/organizations")
def list_organizations(
    current_user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    orgs = db.query(Organization).order_by(Organization.id.asc()).all()
    return [
        {
            "id": o.id,
            "name": o.name,
            "country_iso": o.country.iso_code if o.country else "",
            "org_type": o.org_type,
            "contact_email": o.contact_email,
            "registration_number": o.registration_number,
            "verification_status": o.verification_status,
            "verification_notes": o.verification_notes,
            "is_synthetic": o.is_synthetic,
        }
        for o in orgs
    ]


@router.patch("/organizations/{org_id}/verify")
def verify_organization(
    org_id: int,
    payload: OrgVerificationRequest,
    request: Request,
    current_user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Organization not found.")
    if current_user.is_demo and not org.is_synthetic:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Demo accounts cannot verify real organizations.")
    org.verification_status = payload.verification_status
    org.verification_notes = payload.verification_notes.strip()
    db.commit()
    record_audit_log(
        db,
        action="ORGANIZATION_VERIFICATION_UPDATED",
        resource_type="organization",
        resource_id=str(org.id),
        user_id=current_user.id,
        details={"status": payload.verification_status},
        ip_address=request.client.host if request.client else "local",
    )
    return {"id": org.id, "verification_status": org.verification_status, "verification_notes": org.verification_notes}


@router.get("/credentials")
def list_all_credentials(
    current_user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    creds = db.query(Credential).order_by(Credential.uploaded_at.desc()).all()
    return [
        {
            "id": c.id,
            "profile_id": c.profile_id,
            "candidate_name": c.profile.display_name if c.profile else "",
            "title": c.title,
            "credential_type": c.credential_type,
            "original_filename": c.original_filename,
            "sha256_hash": c.sha256_hash,
            "status": c.status,
            "uploaded_at": c.uploaded_at.isoformat() if c.uploaded_at else "",
            "reviews_count": len(c.reviews),
        }
        for c in creds
    ]


@router.post("/credentials/{credential_id}/review")
def review_credential(
    credential_id: int,
    payload: CredentialReviewRequest,
    request: Request,
    current_user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    cred = db.query(Credential).filter(Credential.id == credential_id).first()
    if not cred:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Credential not found.")
    if current_user.is_demo and cred.profile and not cred.profile.is_synthetic:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Demo accounts cannot review real user credentials.")

    if payload.new_status == "Externally verified" and not payload.external_reference.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="External verification requires an explicit issuing-authority / DataFlow / NMC reference.",
        )

    prev = cred.status
    cred.status = payload.new_status
    review = CredentialReview(
        credential_id=cred.id,
        reviewer_user_id=current_user.id,
        previous_status=prev,
        new_status=payload.new_status,
        comment=payload.comment.strip(),
        external_reference=payload.external_reference.strip(),
    )
    db.add(review)
    db.commit()
    record_audit_log(
        db,
        action="CREDENTIAL_REVIEWED",
        resource_type="credential",
        resource_id=str(cred.id),
        user_id=current_user.id,
        details={"from": prev, "to": payload.new_status},
        ip_address=request.client.host if request.client else "local",
    )
    return {
        "credential_id": cred.id,
        "previous_status": prev,
        "new_status": cred.status,
        "comment": review.comment,
        "external_reference": review.external_reference,
    }


@router.get("/flagged-jobs")
def list_flagged_jobs(
    current_user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    jobs = (
        db.query(Job)
        .filter((Job.status == "flagged") | (Job.fraud_risk_score >= 0.25))
        .order_by(Job.fraud_risk_score.desc())
        .all()
    )
    return [job_to_dict(j) for j in jobs]


@router.get("/regulatory-requirements")
def list_regulatory_requirements(
    current_user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    reqs = db.query(RegulatoryRequirement).order_by(RegulatoryRequirement.id.asc()).all()
    return [
        {
            "id": r.id,
            "code": r.code,
            "title": r.title,
            "authority": r.authority.name if r.authority else "",
            "jurisdiction": r.authority.jurisdiction.code if r.authority and r.authority.jurisdiction else "",
            "official_fee_display": r.official_fee_display,
            "estimated_cost_usd": r.estimated_cost_usd,
            "estimated_weeks": r.estimated_weeks,
            "status": r.status,
            "source_url": r.source_url,
            "review_date": r.review_date,
            "uncertainty_notes": r.uncertainty_notes,
        }
        for r in reqs
    ]


@router.patch("/regulatory-requirements/{req_id}")
def update_regulatory_requirement(
    req_id: int,
    payload: RegulatoryUpdateRequest,
    request: Request,
    current_user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    if current_user.is_demo:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Demo accounts cannot alter platform regulatory rules.")
    req = db.query(RegulatoryRequirement).filter(RegulatoryRequirement.id == req_id).first()
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Regulatory requirement not found.")
    if payload.status is not None:
        req.status = payload.status
    if payload.official_fee_display is not None:
        req.official_fee_display = payload.official_fee_display
    if payload.estimated_cost_usd is not None:
        req.estimated_cost_usd = payload.estimated_cost_usd
    if payload.estimated_weeks is not None:
        req.estimated_weeks = payload.estimated_weeks
    if payload.uncertainty_notes is not None:
        req.uncertainty_notes = payload.uncertainty_notes
    if payload.review_date is not None:
        req.review_date = payload.review_date
    db.commit()
    record_audit_log(
        db,
        action="REGULATORY_REQUIREMENT_UPDATED",
        resource_type="regulatory_requirement",
        resource_id=str(req.id),
        user_id=current_user.id,
        ip_address=request.client.host if request.client else "local",
    )
    return {"id": req.id, "code": req.code, "status": req.status, "review_date": req.review_date}


@router.get("/audit-logs")
def get_audit_logs(
    limit: int = 80,
    current_user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(min(limit, 200)).all()
    return [
        {
            "id": l.id,
            "user_id": l.user_id,
            "action": l.action,
            "resource_type": l.resource_type,
            "resource_id": l.resource_id,
            "details": json.loads(l.details_json or "{}"),
            "ip_address": l.ip_address,
            "created_at": l.created_at.isoformat() if l.created_at else "",
        }
        for l in logs
    ]


@router.get("/evaluation-report")
def get_ai_evaluation_report(
    current_user: User = Depends(require_role("admin", "employer", "candidate")),
) -> Dict[str, Any]:
    if not EVAL_REPORT_PATH.exists():
        return {
            "available": False,
            "message": "Run scripts/run_evaluation.py to generate reproducible benchmark metrics.",
        }
    return {"available": True, **json.loads(EVAL_REPORT_PATH.read_text(encoding="utf-8"))}
