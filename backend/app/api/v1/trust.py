from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.core.audit import record_audit_log
from app.core.database import get_db
from app.core.rate_limit import rate_limit_upload
from app.core.security import get_current_user, require_role
from app.models import Credential, Employer, ProfessionalProfile, User
from app.schemas.innovation import AssistantQueryRequest, WorkforceSimulationRequest
from app.services.career_assistant import answer_career_question
from app.services.credential_service import (
    delete_credential_file,
    read_credential_file,
    save_credential_file,
    verify_stored_file_integrity,
)
from app.services.storage_backend import is_persistent_storage_configured
from app.services.ethics_engine import evaluate_employer_ethical_alerts, evaluate_ethical_recruitment_context
from app.services.workforce_simulator import run_workforce_simulation

router = APIRouter(prefix="/trust", tags=["Ethics, Credentials, Assistant & Workforce Simulator"])


def _serialize_credential(c: Credential) -> Dict[str, Any]:
    return {
        "id": c.id,
        "profile_id": c.profile_id,
        "title": c.title,
        "credential_type": c.credential_type,
        "original_filename": c.original_filename,
        "mime_type": c.mime_type,
        "file_size_bytes": c.file_size_bytes,
        "sha256_hash": c.sha256_hash,
        "status": c.status,
        "uploaded_at": c.uploaded_at.isoformat() if c.uploaded_at else "",
        "integrity_disclaimer": (
            "SHA-256 hash establishes file integrity since upload ONLY. "
            "It does NOT prove official credential authenticity without human/primary-source verification."
        ),
        "reviews": [
            {
                "id": r.id,
                "previous_status": r.previous_status,
                "new_status": r.new_status,
                "comment": r.comment,
                "external_reference": r.external_reference,
                "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else "",
            }
            for r in c.reviews
        ],
    }


@router.get("/ethics/overview")
def get_ethics_overview(
    source_country_iso: Optional[str] = None,
    target_country_iso: Optional[str] = None,
    list_version: str = "2026",
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    return evaluate_ethical_recruitment_context(
        db,
        source_country_iso=source_country_iso,
        target_country_iso=target_country_iso,
        list_version=list_version,
    )


@router.get("/ethics/employer")
def get_employer_ethics(
    list_version: str = "2026",
    current_user: User = Depends(require_role("employer", "admin")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    if current_user.role.name == "employer":
        emp = db.query(Employer).filter(Employer.user_id == current_user.id).first()
        if emp:
            return evaluate_employer_ethical_alerts(db, emp.organization_id, list_version=list_version)
    return evaluate_ethical_recruitment_context(db, list_version=list_version)


@router.post("/credentials/upload", status_code=status.HTTP_201_CREATED)
async def upload_credential(
    request: Request,
    title: str = Form(..., min_length=2, max_length=200),
    credential_type: str = Form(..., min_length=2, max_length=64),
    file: UploadFile = File(...),
    _: None = Depends(rate_limit_upload),
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    if current_user.is_demo:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Shared demo accounts are read-only. Register a free personal account to upload documents.",
        )
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate profile not found.")
    if not is_persistent_storage_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Private document uploads are disabled until persistent private storage is configured.",
        )

    raw_bytes = await file.read()
    meta = save_credential_file(raw_bytes, file.filename or "credential.pdf", file.content_type or "application/pdf")

    cred = Credential(
        profile_id=profile.id,
        title=title.strip(),
        credential_type=credential_type.strip(),
        original_filename=str(meta["original_filename"]),
        stored_path=str(meta["stored_path"]),
        mime_type=str(meta["mime_type"]),
        file_size_bytes=int(meta["file_size_bytes"]),
        sha256_hash=str(meta["sha256_hash"]),
        status="Submitted",
    )
    db.add(cred)
    db.commit()
    db.refresh(cred)
    record_audit_log(
        db,
        action="CREDENTIAL_UPLOADED",
        resource_type="credential",
        resource_id=str(cred.id),
        user_id=current_user.id,
        details={"sha256": cred.sha256_hash, "type": cred.credential_type},
        ip_address=request.client.host if request.client else "local",
    )
    return _serialize_credential(cred)


@router.get("/credentials/me")
def list_my_credentials(
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        return []
    creds = db.query(Credential).filter(Credential.profile_id == profile.id).order_by(Credential.uploaded_at.desc()).all()
    return [_serialize_credential(c) for c in creds]


@router.get("/credentials/{credential_id}/integrity")
def check_credential_integrity(
    credential_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    cred = db.query(Credential).filter(Credential.id == credential_id).first()
    if not cred:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Credential not found.")

    role = current_user.role.name
    if role == "candidate":
        if not current_user.profile or cred.profile_id != current_user.profile.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unauthorized access.")
    elif role not in {"employer", "admin"}:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")

    return {
        "credential_id": cred.id,
        "status": cred.status,
        **verify_stored_file_integrity(cred.stored_path, cred.sha256_hash),
    }


@router.get("/credentials/{credential_id}/download")
def download_credential(
    credential_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cred = db.query(Credential).filter(Credential.id == credential_id).first()
    if not cred:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Credential not found.")

    role = current_user.role.name if current_user.role else ""
    if role == "candidate":
        if not current_user.profile or cred.profile_id != current_user.profile.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unauthorized access.")
    elif role == "admin":
        if current_user.is_demo and cred.profile and not cred.profile.is_synthetic:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Demo admin cannot download real user documents.")
    else:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")

    try:
        raw = read_credential_file(cred.stored_path)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored file not found.") from exc

    return Response(
        content=raw,
        media_type=cred.mime_type or "application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="{cred.original_filename}"'},
    )


@router.delete("/credentials/{credential_id}", status_code=status.HTTP_200_OK)
def delete_credential(
    credential_id: int,
    request: Request,
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    cred = db.query(Credential).filter(Credential.id == credential_id).first()
    if not cred:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Credential not found.")
    if not current_user.profile or cred.profile_id != current_user.profile.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unauthorized access.")

    delete_credential_file(cred.stored_path)
    db.delete(cred)
    db.commit()
    record_audit_log(
        db,
        action="CREDENTIAL_DELETED",
        resource_type="credential",
        resource_id=str(credential_id),
        user_id=current_user.id,
        ip_address=request.client.host if request.client else "local",
    )
    return {"status": "deleted", "credential_id": credential_id}


@router.post("/assistant/ask")
def ask_career_assistant(
    payload: AssistantQueryRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    return answer_career_question(db, payload.question, top_k=payload.top_k)


@router.post("/workforce-simulator")
def simulate_employer_workforce(
    payload: WorkforceSimulationRequest,
    current_user: User = Depends(require_role("employer", "admin")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    if current_user.is_demo:
        # Demo accounts are strictly confined to synthetic candidate pools
        payload.use_synthetic_pool = True
    return run_workforce_simulation(db, payload)
