import json
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.audit import record_audit_log
from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import rate_limit_auth
from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.models import (
    CareerDigitalTwin,
    Country,
    Credential,
    Employer,
    Organization,
    ProfessionalProfile,
    Role,
    User,
)
from app.schemas.auth import (
    ChangePasswordRequest,
    DemoAccountOut,
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _to_user_out(user: User) -> UserOut:
    role_name = user.role.name if user.role else "candidate"
    profession = user.profile.profession if (role_name == "candidate" and user.profile) else None
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=role_name,
        profession=profession,
        is_active=user.is_active,
        is_demo=user.is_demo,
        created_at=user.created_at,
    )


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    request: Request,
    _: None = Depends(rate_limit_auth),
    db: Session = Depends(get_db),
):
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    role = db.query(Role).filter(Role.name == payload.role).first()
    if not role:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported role.")

    user = User(
        email=payload.email.lower(),
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        role_id=role.id,
        is_active=True,
        is_demo=False,
    )
    db.add(user)
    db.flush()

    country = db.query(Country).filter(Country.iso_code == payload.country_iso.upper()).first()
    if not country:
        country = db.query(Country).filter(Country.iso_code == "UK").first()

    if payload.role == "candidate":
        profile = ProfessionalProfile(
            user_id=user.id,
            display_name=user.full_name,
            nationality_country_id=country.id if country else None,
            current_country_id=country.id if country else None,
            profession="Unknown / Pending Confirmation",
            specialization="",
            years_experience=None,
            preferred_countries_json=json.dumps([]),
            is_synthetic=False,
        )
        db.add(profile)
        db.flush()
        db.add(CareerDigitalTwin(profile_id=profile.id, active_state_json=json.dumps({"baseline": True})))
    elif payload.role == "employer":
        org_name = (payload.organization_name or f"{user.full_name} Healthcare Organization").strip()
        org = Organization(
            name=org_name,
            country_id=country.id if country else 1,
            org_type="Healthcare Employer",
            contact_email=user.email,
            verification_status="pending",
            verification_notes="Submitted upon employer registration; awaiting admin review.",
            is_synthetic=False,
        )
        db.add(org)
        db.flush()
        db.add(Employer(user_id=user.id, organization_id=org.id, job_title="Healthcare Recruiter"))

    db.commit()
    db.refresh(user)
    record_audit_log(
        db,
        action="USER_REGISTERED",
        resource_type="user",
        resource_id=str(user.id),
        user_id=user.id,
        details={"role": payload.role},
        ip_address=request.client.host if request.client else "local",
    )

    token = create_access_token(
        subject=str(user.id),
        role=payload.role,
        extra_claims={"tv": getattr(user, "token_version", 1)},
    )
    return TokenResponse(access_token=token, user=_to_user_out(user))


@router.post("/login", response_model=TokenResponse)
def login(
    payload: LoginRequest,
    request: Request,
    _: None = Depends(rate_limit_auth),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        record_audit_log(
            db,
            action="LOGIN_FAILED",
            resource_type="auth",
            details={"email": payload.email.lower()},
            ip_address=request.client.host if request.client else "local",
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is deactivated.")

    role_name = user.role.name if user.role else "candidate"
    record_audit_log(
        db,
        action="USER_LOGIN",
        resource_type="user",
        resource_id=str(user.id),
        user_id=user.id,
        details={"role": role_name, "is_demo": user.is_demo},
        ip_address=request.client.host if request.client else "local",
    )
    token = create_access_token(
        subject=str(user.id),
        role=role_name,
        extra_claims={"tv": getattr(user, "token_version", 1)},
    )
    return TokenResponse(access_token=token, user=_to_user_out(user))


@router.get("/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)):
    return _to_user_out(current_user)


@router.get("/demo-accounts", response_model=List[DemoAccountOut])
def get_demo_accounts():
    """Return clearly labeled synthetic demonstration accounts for candidate and employer sandbox exploration."""
    if not get_settings().ENABLE_PUBLIC_DEMO_ACCOUNTS:
        return []
    return [
        DemoAccountOut(
            role="candidate",
            label="Healthcare Professional — Ananya Sharma (ICU RN, India)",
            email="ananya.sharma@demo.carebridge.ai",
            password="DemoNurse2026!",
            description="Synthetic RN profile (4.5 yrs ICU, BSc Nursing, IELTS 6.5) showcasing gap analysis, Digital Twin simulation, and pathway planning.",
        ),
        DemoAccountOut(
            role="candidate",
            label="Healthcare Professional — Grace Mensah (ER RN, Ghana — Historical 2023 / 2026 Safeguards)",
            email="grace.mensah@demo.carebridge.ai",
            password="DemoNurse2026!",
            description="Synthetic RN profile demonstrating ethical mobility protections alongside the WHO Safeguards 2023 -> 2026 transition (Ghana exited the active 2026 list).",
        ),
        DemoAccountOut(
            role="employer",
            label="Employer — Royal Nightingale NHS Trust (UK)",
            email="recruiter@nhs-royaldemo.uk.example",
            password="DemoEmployer2026!",
            description="Synthetic UK NHS employer sandbox for vacancy management, candidate search, ethical alerts, and workforce simulation.",
        ),
        DemoAccountOut(
            role="employer",
            label="Employer — Al Zahra Horizon Medical Center (Dubai DHA)",
            email="talent@alzahra-demo.ae.example",
            password="DemoEmployer2026!",
            description="Synthetic Dubai DHA employer sandbox illustrating UAE jurisdiction-specific licensing requirements.",
        ),
    ]


@router.post("/change-password", status_code=status.HTTP_200_OK)
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    _: None = Depends(rate_limit_auth),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Rotate password for authenticated non-sandbox accounts and administrators."""
    role_name = current_user.role.name if current_user.role else "candidate"
    if current_user.is_demo and role_name != "admin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Shared candidate and employer sample sandbox passwords cannot be modified.",
        )
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Current password is incorrect.",
        )
    if payload.current_password == payload.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must differ from the current password.",
        )
    current_user.password_hash = hash_password(payload.new_password)
    current_user.token_version = int(getattr(current_user, "token_version", 1)) + 1
    if role_name == "admin":
        current_user.is_demo = False
    db.commit()
    record_audit_log(
        db,
        action="PASSWORD_ROTATED",
        resource_type="user",
        resource_id=str(current_user.id),
        user_id=current_user.id,
        details={"role": role_name},
        ip_address=request.client.host if request.client else "local",
    )
    return {"status": "updated", "message": "Password rotated successfully."}


@router.delete("/me", status_code=status.HTTP_200_OK)
def delete_my_account(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Allow non-demo users to delete their personal account, stored credential files, and profile data."""
    if current_user.is_demo:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Public demonstration accounts cannot be deleted.",
        )

    uid = current_user.id
    if current_user.profile:
        creds = db.query(Credential).filter(Credential.profile_id == current_user.profile.id).all()
        for cred in creds:
            p = Path(cred.stored_path)
            if p.exists() and p.is_file():
                p.unlink(missing_ok=True)

    db.delete(current_user)
    db.commit()
    record_audit_log(
        db,
        action="USER_DATA_DELETED",
        resource_type="user",
        resource_id=str(uid),
        user_id=None,
        details={"deleted_user_id": uid},
        ip_address=request.client.host if request.client else "local",
    )
    return {"status": "deleted", "message": "Account and personal data permanently removed."}
