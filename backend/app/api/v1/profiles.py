import json
from pathlib import Path
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.audit import record_audit_log
from app.core.database import get_db
from app.core.rate_limit import rate_limit_upload
from app.core.security import require_role
from app.models import (
    Certification,
    Country,
    Experience,
    ProfessionalProfile,
    ProfessionalSkill,
    Qualification,
    Skill,
    User,
)
from app.schemas.profile import ProfileUpdateRequest
from app.services.profile_serializer import profile_to_state
from app.services.resume_parser import (
    ResumeExtractionError,
    extract_pdf_text,
    generate_synthetic_sample_resumes,
    parse_resume_text,
)

router = APIRouter(prefix="/profiles", tags=["Professional Profiles & Resume NLP"])

SAMPLE_RESUMES_DIR = Path(__file__).resolve().parents[3] / "data" / "sample_resumes"


def _get_or_create_profile(db: Session, user: User) -> ProfessionalProfile:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == user.id).first()
    if not profile:
        profile = ProfessionalProfile(
            user_id=user.id,
            display_name=user.full_name,
            profession="Unknown / Pending Confirmation",
            specialization="",
            years_experience=None,
            preferred_countries_json="[]",
            is_synthetic=False,
        )
        db.add(profile)
        db.flush()
    return profile


@router.get("/me")
def get_my_profile(
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = _get_or_create_profile(db, current_user)
    db.commit()
    db.refresh(profile)
    return profile_to_state(profile)


@router.put("/me")
def update_my_profile(
    payload: ProfileUpdateRequest,
    request: Request,
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = _get_or_create_profile(db, current_user)

    if payload.display_name is not None:
        profile.display_name = payload.display_name.strip()
    if payload.nationality_iso is not None:
        c = db.query(Country).filter(Country.iso_code == payload.nationality_iso.upper()).first()
        if c:
            profile.nationality_country_id = c.id
    if payload.current_country_iso is not None:
        c = db.query(Country).filter(Country.iso_code == payload.current_country_iso.upper()).first()
        if c:
            profile.current_country_id = c.id
    if payload.profession is not None:
        profile.profession = payload.profession.strip() or "Unknown / Pending Confirmation"
    if "years_experience" in payload.model_fields_set:
        profile.years_experience = payload.years_experience
    if payload.specialization is not None:
        profile.specialization = payload.specialization.strip()
    if payload.summary is not None:
        profile.summary = payload.summary
    if payload.budget_usd is not None:
        profile.budget_usd = payload.budget_usd
    if payload.available_weeks is not None:
        profile.available_weeks = payload.available_weeks
    if payload.preferred_countries is not None:
        profile.preferred_countries_json = json.dumps([c.upper() for c in payload.preferred_countries])
    if payload.language_proficiency is not None:
        profile.language_proficiency_json = json.dumps(payload.language_proficiency)
    if payload.exam_status is not None:
        profile.exam_status_json = json.dumps(payload.exam_status)
    if payload.registration_status is not None:
        profile.registration_status_json = json.dumps(payload.registration_status)
    if payload.mark_resume_reviewed is not None:
        profile.resume_reviewed = payload.mark_resume_reviewed

    if payload.skills is not None:
        db.query(ProfessionalSkill).filter(ProfessionalSkill.profile_id == profile.id).delete()
        seen_names = set()
        for sk_name in payload.skills:
            clean = sk_name.strip()
            if not clean or clean.lower() in seen_names:
                continue
            seen_names.add(clean.lower())
            sk = db.query(Skill).filter(Skill.name == clean).first()
            if not sk:
                sk = Skill(name=clean, category="Clinical")
                db.add(sk)
                db.flush()
            db.add(
                ProfessionalSkill(
                    profile_id=profile.id,
                    skill_id=sk.id,
                    proficiency_level="Proficient",
                    is_verified=False,
                    source="user_reviewed",
                )
            )

    if payload.qualifications is not None:
        db.query(Qualification).filter(Qualification.profile_id == profile.id).delete()
        for q in payload.qualifications:
            db.add(
                Qualification(
                    profile_id=profile.id,
                    degree_title=q.degree_title,
                    institution=q.institution,
                    country=q.country,
                    completion_year=q.completion_year,
                    duration_years=q.duration_years,
                    is_verified=False,
                )
            )

    if payload.certifications is not None:
        db.query(Certification).filter(Certification.profile_id == profile.id).delete()
        for cert in payload.certifications:
            db.add(
                Certification(
                    profile_id=profile.id,
                    name=cert.name,
                    issuing_body=cert.issuing_body,
                    issue_year=cert.issue_year,
                    is_verified=False,
                )
            )

    if payload.experiences is not None:
        db.query(Experience).filter(Experience.profile_id == profile.id).delete()
        for exp in payload.experiences:
            db.add(
                Experience(
                    profile_id=profile.id,
                    job_title=exp.job_title,
                    facility_name=exp.facility_name,
                    country=exp.country,
                    specialty=exp.specialty,
                    start_date=exp.start_date,
                    end_date=exp.end_date,
                    years_duration=exp.years_duration,
                    is_verified=False,
                )
            )

    db.commit()
    db.refresh(profile)
    record_audit_log(
        db,
        action="PROFILE_UPDATED",
        resource_type="professional_profile",
        resource_id=str(profile.id),
        user_id=current_user.id,
        ip_address=request.client.host if request.client else "local",
    )
    return profile_to_state(profile)


@router.post("/me/resume/extract")
async def upload_and_extract_resume(
    request: Request,
    file: UploadFile = File(...),
    _: None = Depends(rate_limit_upload),
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """
    Extract structured profile information from an uploaded PDF resume using PyMuPDF + spaCy.
    Never silently overwrites verified fields; stages extracted output for mandatory human review.
    """
    if current_user.is_demo:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Shared demo accounts are read-only. Register a free personal account to upload resumes.",
        )
    raw_bytes = await file.read()
    try:
        raw_text, page_count = extract_pdf_text(raw_bytes, file.filename or "resume.pdf")
    except ResumeExtractionError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": exc.code, "message": exc.message},
        ) from exc

    extracted = parse_resume_text(raw_text)
    extracted["filename"] = file.filename
    extracted["page_count"] = page_count

    profile = _get_or_create_profile(db, current_user)
    profile.resume_raw_text = raw_text[:15000]
    profile.resume_extracted_json = json.dumps(extracted)
    profile.resume_reviewed = False
    db.commit()

    record_audit_log(
        db,
        action="RESUME_EXTRACTED",
        resource_type="professional_profile",
        resource_id=str(profile.id),
        user_id=current_user.id,
        details={"filename": file.filename, "pages": page_count, "skills_found": len(extracted["skills"])},
        ip_address=request.client.host if request.client else "local",
    )
    return extracted


@router.get("/sample-resumes")
def list_sample_resumes() -> List[Dict[str, str]]:
    paths = generate_synthetic_sample_resumes(SAMPLE_RESUMES_DIR)
    return [
        {
            "filename": p.name,
            "label": "Ananya Sharma — ICU Nurse (Synthetic Demo)"
            if "ananya" in p.name
            else "Grace Mensah — ER Nurse (Synthetic Demo)",
            "download_url": f"/api/v1/profiles/sample-resumes/{p.name}",
        }
        for p in paths
    ]


@router.get("/sample-resumes/{filename}")
def download_sample_resume(filename: str):
    generate_synthetic_sample_resumes(SAMPLE_RESUMES_DIR)
    safe_name = Path(filename).name
    target = (SAMPLE_RESUMES_DIR / safe_name).resolve()
    if not str(target).startswith(str(SAMPLE_RESUMES_DIR.resolve())) or not target.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sample resume not found.")
    return FileResponse(path=str(target), media_type="application/pdf", filename=safe_name)
