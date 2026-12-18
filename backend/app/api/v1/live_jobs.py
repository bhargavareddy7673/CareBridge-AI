import json
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.rate_limit import rate_limit_live_analyzer
from app.core.security import get_current_user, require_role
from app.models import (
    ExternalTrackedApplication,
    LiveProviderState,
    LiveVacancy,
    ProfessionalProfile,
    SavedLiveJob,
    User,
)
from app.services.eligibility_engine import evaluate_job_eligibility
from app.services.job_search import (
    build_search_suggestions,
    get_browse_specialties,
    search_jobs_ranked,
)
from app.services.live_providers.base import (
    classify_healthcare_role,
    classify_nursing_specialty,
    extract_experience_years,
    extract_skills_from_text,
    extract_visa_sponsorship_status,
    parse_salary_string,
    sanitize_plain_text,
)

COUNTRY_DEFAULTS: Dict[str, tuple[str, str, str]] = {
    "UK": ("United Kingdom", "UK-NMC", "GBP"),
    "DE": ("Germany", "DE-FED", "EUR"),
    "AE": ("United Arab Emirates", "AE-DHA", "AED"),
}
from app.services.live_providers.sync_service import ensure_provider_states, expire_closed_vacancies
from app.services.matching_engine import match_candidate_to_jobs
from app.services.profile_serializer import profile_to_state

router = APIRouter(prefix="/live-jobs", tags=["Live Healthcare Vacancies"])

SUPPORTED_ASSESSMENT_ROLES = {"Registered Nurse"}

OFFICIAL_HEALTHCARE_PORTALS: List[Dict[str, str]] = [
    {
        "id": "nhs-jobs",
        "name": "NHS Jobs Official Portal (UK)",
        "country_iso": "UK",
        "country_name": "United Kingdom",
        "url": "https://www.jobs.nhs.uk/",
        "access_type": "Open self-serve XML/RSS feed connected",
        "description": "Official UK NHS vacancy service for registered nurses and allied health roles.",
    },
    {
        "id": "ba-jobsuche",
        "name": "Germany Federal Employment Agency (BA Jobsuche)",
        "country_iso": "DE",
        "country_name": "Germany",
        "url": "https://www.arbeitsagentur.de/jobsuche/",
        "access_type": "Official external portal link",
        "description": "Germany national public employment portal for Pflegefachkraft & hospital vacancies.",
    },
    {
        "id": "make-it-in-germany",
        "name": "Make it in Germany — Nursing Recognition & Jobs",
        "country_iso": "DE",
        "country_name": "Germany",
        "url": "https://www.make-it-in-germany.com/en/",
        "access_type": "Official government information & portal",
        "description": "Official German government portal for skilled healthcare migration & Anerkennung.",
    },
    {
        "id": "mediclinic-me",
        "name": "Mediclinic Middle East Official Careers (UAE)",
        "country_iso": "AE",
        "country_name": "United Arab Emirates",
        "url": "https://careers.mediclinic.com/MiddleEast",
        "access_type": "Official employer career portal (no open public API)",
        "description": "Official hospital network vacancies across Dubai (DHA) and Abu Dhabi (DoH).",
    },
    {
        "id": "cleveland-abudhabi",
        "name": "Cleveland Clinic Abu Dhabi Official Careers (UAE)",
        "country_iso": "AE",
        "country_name": "United Arab Emirates",
        "url": "https://www.clevelandclinicabudhabi.ae/en/careers",
        "access_type": "Official employer career portal (no open public API)",
        "description": "Official DoH Abu Dhabi nursing and clinical vacancies.",
    },
]


class AnalyzePastedJobRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    employer_name: str = Field(default="", max_length=160)
    country_iso: str = Field(default="UK", max_length=8)
    jurisdiction_code: Optional[str] = Field(default=None, max_length=32)
    description: str = Field(..., min_length=20, max_length=12000)
    role: Optional[str] = Field(default=None, max_length=80)
    experience_years: Optional[float] = Field(default=None, ge=0.0, le=50.0)


def _derive_salary_band(salary_min: Optional[float], salary_period: Optional[str]) -> str:
    if not salary_min:
        return "unspecified"
    annual = salary_min * (12.0 if salary_period == "monthly" else 1.0)
    if annual < 35000:
        return "entry_pay"
    if annual < 55000:
        return "mid_pay"
    return "senior_pay"


def _visa_sponsorship_label(status_val: str) -> str:
    if status_val == "confirmed":
        return "Visa Sponsorship Confirmed"
    if status_val == "not_offered":
        return "Visa Sponsorship Not Offered"
    return "Visa Sponsorship Not Confirmed"


def _live_vacancy_to_job_dict(v: LiveVacancy) -> Dict[str, Any]:
    skills = json.loads(v.required_skills_json or "[]")
    return {
        "id": v.id,
        "title": v.title,
        "display_title": v.title,
        "organization_name": v.employer_name,
        "facility_type": "Public / Healthcare Employer",
        "country_iso": v.country_iso,
        "country_name": v.country_name,
        "jurisdiction_code": v.jurisdiction_code,
        "city_region": v.city_region,
        "professional_role": v.healthcare_role,
        "specialty": v.specialty,
        "description": v.description_excerpt,
        "min_experience_years": v.min_experience_years if v.min_experience_years is not None else 0.0,
        "declared_min_experience_years": v.min_experience_years,
        "required_language": v.required_language,
        "required_license": v.required_license,
        "salary_range": v.salary_display or "",
        "salary_band": _derive_salary_band(v.salary_min, v.salary_period),
        "employment_type": v.employment_type or "",
        "visa_sponsorship": v.visa_sponsorship_status == "confirmed",
        "visa_sponsorship_status": v.visa_sponsorship_status,
        "relocation_support": False,
        "desired_skills": skills,
        "status": v.status,
        "fraud_risk_level": "low",
        "fraud_risk_score": 0.0,
        "is_synthetic": False,
        "is_live": True,
        "provider": v.provider,
        "external_id": v.external_id,
        "salary_is_provider_estimated": bool(v.salary_is_provider_estimated),
        "posted_at": v.posted_at,
        "closing_at": v.closing_at,
        "source_url": v.source_url,
        "apply_url": v.apply_url,
        "attribution_text": v.attribution_text,
        "attribution_url": v.attribution_url,
        "last_checked_at": v.last_checked_at.isoformat() if v.last_checked_at else None,
        "last_seen_at": v.last_seen_at.isoformat() if v.last_seen_at else None,
    }


def _apply_live_filters(
    job_dicts: List[Dict[str, Any]],
    *,
    role: Optional[str] = None,
    specialty: Optional[str] = None,
    country_iso: Optional[str] = None,
    city_region: Optional[str] = None,
    experience_level: Optional[str] = None,
    salary_band: Optional[str] = None,
    employment_type: Optional[str] = None,
    visa_sponsorship: Optional[str] = None,
    provider: Optional[str] = None,
    search: Optional[str] = None,
    saved_ids: Optional[set[int]] = None,
    saved_only: bool = False,
) -> tuple[List[Dict[str, Any]], Dict[str, Any]]:
    filtered = list(job_dicts)
    if role and role.strip() and role.strip().lower() not in {"all"}:
        rl = role.strip().lower()
        filtered = [j for j in filtered if rl in j.get("professional_role", "").lower()]
    if provider and provider.strip() and provider.strip().lower() != "all":
        pv = provider.strip().lower()
        filtered = [j for j in filtered if j.get("provider", "").lower() == pv]
    if country_iso and country_iso.strip() and country_iso.strip().upper() != "ALL":
        c_up = country_iso.strip().upper()
        filtered = [j for j in filtered if j["country_iso"].upper() == c_up]
    if city_region and city_region.strip():
        cr = city_region.strip().lower()
        filtered = [j for j in filtered if cr in j.get("city_region", "").lower()]
    if specialty and specialty.strip():
        sp = specialty.strip().lower()
        filtered = [j for j in filtered if sp in j.get("specialty", "").lower()]
    if experience_level and experience_level.strip():
        el = experience_level.strip().lower()
        if el == "entry":
            filtered = [j for j in filtered if float(j.get("min_experience_years") or 0) <= 1.0]
        elif el == "mid":
            filtered = [j for j in filtered if 1.5 <= float(j.get("min_experience_years") or 0) <= 3.5]
        elif el == "senior":
            filtered = [j for j in filtered if float(j.get("min_experience_years") or 0) >= 4.0]
    if salary_band and salary_band.strip():
        sb = salary_band.strip().lower()
        filtered = [j for j in filtered if j.get("salary_band") == sb]
    if employment_type and employment_type.strip():
        et = employment_type.strip().lower()
        filtered = [j for j in filtered if et in j.get("employment_type", "").lower()]
    if visa_sponsorship and visa_sponsorship.strip():
        vs = visa_sponsorship.strip().lower()
        if vs in {"true", "confirmed"}:
            filtered = [j for j in filtered if j.get("visa_sponsorship_status") == "confirmed"]
        elif vs in {"false", "not_confirmed", "unknown"}:
            filtered = [j for j in filtered if j.get("visa_sponsorship_status") != "confirmed"]
    if saved_only and saved_ids is not None:
        filtered = [j for j in filtered if j["id"] in saved_ids]

    if search and search.strip():
        return search_jobs_ranked(filtered, search, all_open_job_dicts=job_dicts)

    return filtered, {
        "query": "",
        "interpreted_terms": [],
        "corrected_terms": {},
        "unsupported_role_detected": None,
        "match_mode": "browse",
        "did_you_mean": [],
        "related_specialties": [],
        "unfiltered_search_count": len(filtered),
    }


def _decorate_live_match(
    match_item: Dict[str, Any],
    source_dict: Dict[str, Any],
    *,
    candidate_profession: str = "Registered Nurse",
    is_saved: bool = False,
    has_applied_externally: bool = False,
) -> Dict[str, Any]:
    role_name = source_dict.get("professional_role", "Registered Nurse")
    salary_display = source_dict.get("salary_range") or ""
    vs_status = source_dict.get("visa_sponsorship_status") or "unknown"
    is_estimated = bool(source_dict.get("salary_is_provider_estimated"))
    both_supported = (role_name in SUPPORTED_ASSESSMENT_ROLES) and (candidate_profession == "Registered Nurse")

    enriched = {
        **match_item,
        "live_job_id": source_dict["id"],
        "is_live": True,
        "is_synthetic": False,
        "provider": source_dict["provider"],
        "external_id": source_dict["external_id"],
        "healthcare_role": role_name,
        "declared_min_experience_years": source_dict.get("declared_min_experience_years"),
        "salary_display": salary_display if salary_display else "Salary Not Provided",
        "salary_is_provider_estimated": is_estimated,
        "salary_label_note": (
            "Provider-estimated salary" if is_estimated and salary_display else (
                "Employer-advertised salary" if salary_display else "Salary Not Provided"
            )
        ),
        "employment_type": source_dict.get("employment_type") or "Not specified by employer",
        "visa_sponsorship_status": vs_status,
        "visa_sponsorship_label": _visa_sponsorship_label(vs_status),
        "posted_at": source_dict.get("posted_at"),
        "closing_at": source_dict.get("closing_at"),
        "source_url": source_dict["source_url"],
        "apply_url": source_dict["apply_url"],
        "attribution_text": source_dict["attribution_text"],
        "attribution_url": source_dict["attribution_url"],
        "last_checked_at": source_dict.get("last_checked_at"),
        "last_seen_at": source_dict.get("last_seen_at"),
        "is_saved": is_saved,
        "has_applied_externally": has_applied_externally,
        "assessment_supported": both_supported,
        "is_recommended_for_profile": candidate_profession == "Registered Nurse",
    }

    if not both_supported:
        enriched["eligibility_status"] = "ASSESSMENT_UNAVAILABLE"
        scope_actor = role_name if candidate_profession == "Registered Nurse" else candidate_profession
        enriched["recommendation_tier"] = f"Job Discovery Only — Licensing check for {scope_actor} unavailable"
        enriched["met_requirements"] = []
        enriched["missing_requirements"] = [
            {
                "code": "ASSESSMENT_UNAVAILABLE",
                "label": (
                    f"Personalised licensing assessment is currently validated for Registered Nurses only. "
                    f"Current profile/role ({scope_actor}) is outside automated licensing validation."
                ),
            }
        ]
        enriched["unknown_requirements"] = [
            {
                "code": "OUTSIDE_VALIDATED_SCOPE",
                "label": "Statutory licensing rules for this profile or role are outside current validated scope.",
            }
        ]

    return enriched


def _serialize_provider_states(db: Session) -> tuple[List[Dict[str, Any]], Optional[str]]:
    ensure_provider_states(db)
    rows = (
        db.query(LiveProviderState)
        .filter(LiveProviderState.provider_key != "worldbank_nhwa")
        .order_by(LiveProviderState.id.asc())
        .all()
    )
    sources = []
    warnings = []
    for s in rows:
        sources.append(
            {
                "provider_key": s.provider_key,
                "display_name": s.display_name,
                "country_coverage": s.country_coverage,
                "is_configured": bool(s.is_configured),
                "is_enabled": bool(s.is_enabled),
                "attribution_text": s.attribution_text,
                "attribution_url": s.attribution_url,
                "last_attempt_at": s.last_attempt_at.isoformat() if s.last_attempt_at else None,
                "last_success_at": s.last_success_at.isoformat() if s.last_success_at else None,
                "last_status": s.last_status,
                "last_error": s.last_error or "",
                "active_count": s.active_count,
                "daily_requests_used": s.daily_requests_used,
                "daily_quota_limit": s.daily_quota_limit,
            }
        )
        if s.is_configured and s.last_status in {"error", "partial_warning"}:
            warnings.append(f"{s.display_name}: current availability could not be fully confirmed ({s.last_error or s.last_status}).")

    stale_warning = " ".join(warnings) if warnings else None
    return sources, stale_warning


@router.get("/sources")
def get_live_sources_status(db: Session = Depends(get_db)) -> Dict[str, Any]:
    sources, stale_warning = _serialize_provider_states(db)
    total_active = db.query(LiveVacancy).filter(LiveVacancy.status == "active").count()
    return {
        "total_active_live_vacancies": total_active,
        "stale_warning": stale_warning,
        "sources": sources,
        "official_portals": OFFICIAL_HEALTHCARE_PORTALS,
    }


@router.get("/suggestions")
def get_live_job_suggestions(
    q: str = Query(default=""),
    country_iso: Optional[str] = Query(default=None),
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    expire_closed_vacancies(db)
    rows = db.query(LiveVacancy).filter(LiveVacancy.status == "active").all()
    job_dicts = [_live_vacancy_to_job_dict(r) for r in rows]
    return build_search_suggestions(job_dicts, query=q, country_iso=country_iso)


@router.get("/saved")
def list_saved_live_jobs(
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        return []
    rows = (
        db.query(SavedLiveJob)
        .filter(SavedLiveJob.profile_id == profile.id)
        .order_by(SavedLiveJob.created_at.desc())
        .all()
    )
    items = []
    for r in rows:
        if r.live_vacancy:
            jd = _live_vacancy_to_job_dict(r.live_vacancy)
            items.append(
                {
                    "saved_at": r.created_at.isoformat(),
                    "live_job_id": r.live_vacancy.id,
                    "salary_display": jd["salary_range"] or "Salary Not Provided",
                    "visa_sponsorship_label": _visa_sponsorship_label(jd["visa_sponsorship_status"]),
                    **jd,
                }
            )
    return items


@router.post("/analyze-pasted")
def analyze_pasted_real_job(
    payload: AnalyzePastedJobRequest,
    request: Request,
    _: None = Depends(rate_limit_live_analyzer),
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """
    Zero-cost local analysis of any manually pasted real-world job description using MiniLM +
    the deterministic statutory eligibility engine. Never assumes missing information is satisfied.
    """
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate profile not found.")

    clean_title = sanitize_plain_text(payload.title, max_len=200)
    clean_employer = sanitize_plain_text(payload.employer_name or "Pasted Healthcare Employer", max_len=160)
    clean_desc = sanitize_plain_text(payload.description, max_len=5000)

    c_iso = (payload.country_iso or "UK").strip().upper()
    country_name, default_jurisdiction, default_curr = COUNTRY_DEFAULTS.get(c_iso, ("United Kingdom", "UK-NMC", "GBP"))
    jurisdiction = (payload.jurisdiction_code or default_jurisdiction).strip().upper()

    detected_role = payload.role.strip() if payload.role and payload.role.strip() else classify_healthcare_role(clean_title)
    detected_specialty = classify_nursing_specialty(clean_title, clean_desc)
    extracted_skills = extract_skills_from_text(f"{clean_title} {clean_desc}")
    extracted_exp = payload.experience_years if payload.experience_years is not None else extract_experience_years(clean_desc)
    salary_parsed = parse_salary_string(clean_desc, default_currency=default_curr)
    visa_status = extract_visa_sponsorship_status(clean_desc)

    req_language = "Destination official authority language standard"
    req_license = (
        "UK NMC PIN / Registration"
        if jurisdiction == "UK-NMC"
        else ("German Pflegefachkraft Anerkennung" if jurisdiction.startswith("DE-") else "UAE Health Authority License (DHA/DoH/MOHAP)")
    )

    job_dict = {
        "id": 0,
        "title": clean_title,
        "display_title": clean_title,
        "organization_name": clean_employer,
        "facility_type": "User-Submitted Real Vacancy Text",
        "country_iso": c_iso,
        "country_name": country_name,
        "jurisdiction_code": jurisdiction,
        "city_region": country_name,
        "professional_role": detected_role,
        "specialty": detected_specialty,
        "description": clean_desc,
        "min_experience_years": extracted_exp if extracted_exp is not None else 0.0,
        "declared_min_experience_years": extracted_exp,
        "required_language": req_language,
        "required_license": req_license,
        "salary_range": salary_parsed["salary_display"] or "",
        "salary_band": _derive_salary_band(salary_parsed["salary_min"], salary_parsed["salary_period"]),
        "employment_type": "Extracted from pasted description",
        "visa_sponsorship": visa_status == "confirmed",
        "visa_sponsorship_status": visa_status,
        "desired_skills": extracted_skills,
        "is_synthetic": False,
        "is_live": False,
    }

    state = profile_to_state(profile)
    matches, timings = match_candidate_to_jobs(state, [job_dict], include_tfidf=True)
    m = matches[0]

    cand_prof = (profile.profession or "").strip() or "Unknown / Pending Confirmation"
    assessment_supported = (detected_role in SUPPORTED_ASSESSMENT_ROLES) and (cand_prof == "Registered Nurse")
    if not assessment_supported:
        m["eligibility_status"] = "ASSESSMENT_UNAVAILABLE"
        m["recommendation_tier"] = f"Job Discovery Only — Licensing check for {detected_role} / {cand_prof} unavailable"
        m["met_requirements"] = []
        m["missing_requirements"] = [
            {
                "code": "ASSESSMENT_UNAVAILABLE",
                "label": (
                    f"Personalised statutory licensing validation covers Registered Nurses only. "
                    f"Please confirm licensing directly for this role/profile."
                ),
            }
        ]

    return {
        **m,
        "healthcare_role": detected_role,
        "extracted_skills": extracted_skills,
        "declared_min_experience_years": extracted_exp,
        "salary_display": salary_parsed["salary_display"] or "Salary Not Provided",
        "visa_sponsorship_status": visa_status,
        "visa_sponsorship_label": _visa_sponsorship_label(visa_status),
        "employer_requirements": [
            f"Clinical role: {detected_role} ({detected_specialty})",
            (
                f"Experience requested: {extracted_exp:g} year(s)"
                if extracted_exp is not None
                else "Experience requirement: Not explicitly stated in pasted text"
            ),
            (
                f"Skills mentioned: {', '.join(extracted_skills)}"
                if extracted_skills
                else "Skills mentioned: None auto-detected in pasted text"
            ),
        ],
        "statutory_requirements": m["missing_requirements"] if m["missing_requirements"] else m["met_requirements"],
        "assessment_supported": assessment_supported,
        "timings_ms": timings,
        "analysis_disclaimer": (
            "Pasted Job Analysis — evaluated locally at zero cost from text you supplied. "
            "Profile match reflects clinical similarity only and does NOT confirm hiring probability, "
            "visa sponsorship, or statutory license approval."
        ),
    }


@router.get("")
def list_live_jobs_and_match(
    role: Optional[str] = None,
    specialty: Optional[str] = None,
    country_iso: Optional[str] = None,
    city_region: Optional[str] = None,
    experience_level: Optional[str] = None,
    salary_band: Optional[str] = None,
    employment_type: Optional[str] = None,
    eligibility_status: Optional[str] = None,
    visa_sponsorship: Optional[str] = None,
    provider: Optional[str] = None,
    search: Optional[str] = None,
    saved_only: bool = False,
    recommended_only: bool = False,
    sort_by: str = Query(default="recommended", description="recommended|match_desc|experience_asc|eligible_first"),
    limit: int = Query(default=40, ge=1, le=200),
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate profile not found.")

    cand_prof = (profile.profession or "").strip() or "Unknown / Pending Confirmation"
    personalized_supported = cand_prof == "Registered Nurse"
    scope_notice = (
        None
        if personalized_supported
        else (
            f"Detected profession: {cand_prof}. Our personalised healthcare career planning currently supports "
            "Registered Nurses. You can still explore available job opportunities."
        )
    )

    expire_closed_vacancies(db)
    sources, stale_warning = _serialize_provider_states(db)

    if recommended_only and not personalized_supported:
        return {
            "candidate_display_name": profile.display_name,
            "candidate_profession": cand_prof,
            "personalized_recommendations_available": False,
            "scope_notice": scope_notice,
            "total_active_live": db.query(LiveVacancy).filter(LiveVacancy.status == "active").count(),
            "total_evaluated": 0,
            "saved_live_job_ids": [],
            "timings_ms": {"semantic_ms": 0.0, "tfidf_ms": 0.0},
            "search_meta": {
                "query": (search or "").strip(),
                "interpreted_terms": [],
                "corrected_terms": {},
                "unsupported_role_detected": cand_prof,
                "match_mode": "profession_out_of_scope",
                "did_you_mean": [],
                "related_specialties": [],
                "unfiltered_search_count": 0,
            },
            "browse_specialties": [],
            "sources": sources,
            "stale_warning": stale_warning,
            "official_portals": OFFICIAL_HEALTHCARE_PORTALS,
            "results": [],
        }

    from app.core.config import get_settings

    app_settings = get_settings()
    q_active = db.query(LiveVacancy).filter(LiveVacancy.status == "active")
    if app_settings.is_production and not app_settings.ENABLE_PUBLIC_LIVE_FEED_REDISTRIBUTION:
        q_active = q_active.filter(LiveVacancy.provider != "nhs_jobs")
    active_rows = q_active.order_by(LiveVacancy.last_seen_at.desc(), LiveVacancy.id.desc()).all()
    all_dicts = [_live_vacancy_to_job_dict(r) for r in active_rows]
    by_id = {d["id"]: d for d in all_dicts}
    browse_specialties = get_browse_specialties(all_dicts)

    saved_ids = {
        s.live_vacancy_id
        for s in db.query(SavedLiveJob).filter(SavedLiveJob.profile_id == profile.id).all()
    }
    ext_app_live_ids = {
        e.live_vacancy_id
        for e in db.query(ExternalTrackedApplication).filter(
            ExternalTrackedApplication.profile_id == profile.id,
            ExternalTrackedApplication.live_vacancy_id.isnot(None),
        ).all()
        if e.live_vacancy_id
    }

    filtered_dicts, search_meta = _apply_live_filters(
        all_dicts,
        role=role,
        specialty=specialty,
        country_iso=country_iso,
        city_region=city_region,
        experience_level=experience_level,
        salary_band=salary_band,
        employment_type=employment_type,
        visa_sponsorship=visa_sponsorship,
        provider=provider,
        search=search,
        saved_ids=saved_ids,
        saved_only=saved_only,
    )
    search_scores = {d["id"]: float(d.get("_search_score") or 0.0) for d in filtered_dicts}

    state = profile_to_state(profile)
    matches, timings = match_candidate_to_jobs(state, filtered_dicts, include_tfidf=True)

    decorated = [
        _decorate_live_match(
            m,
            by_id[m["job_id"]],
            candidate_profession=cand_prof,
            is_saved=m["job_id"] in saved_ids,
            has_applied_externally=m["job_id"] in ext_app_live_ids,
        )
        for m in matches
        if m["job_id"] in by_id
    ]
    for item in decorated:
        item["search_relevance"] = search_scores.get(item["live_job_id"], 0.0)

    if eligibility_status and eligibility_status.strip():
        es = eligibility_status.strip().upper()
        decorated = [d for d in decorated if d["eligibility_status"] == es]

    sb = (sort_by or "recommended").strip().lower()
    rank_map = {"ELIGIBLE": 0, "PARTIALLY_ELIGIBLE_PENDING": 1, "UNKNOWN": 2, "ASSESSMENT_UNAVAILABLE": 3, "INELIGIBLE": 4}
    if sb == "match_desc":
        decorated.sort(key=lambda m: float(m.get("semantic_score") or 0), reverse=True)
    elif sb == "experience_asc":
        decorated.sort(key=lambda m: (float(m.get("min_experience_years") or 0), -float(m.get("semantic_score") or 0)))
    elif sb == "eligible_first":
        decorated.sort(key=lambda m: (rank_map.get(m.get("eligibility_status", ""), 5), -float(m.get("semantic_score") or 0)))
    elif search and search.strip():
        decorated.sort(
            key=lambda m: (
                -float(m.get("search_relevance") or 0),
                rank_map.get(m.get("eligibility_status", ""), 5),
                -float(m.get("semantic_score") or 0),
            )
        )

    return {
        "candidate_display_name": profile.display_name,
        "candidate_profession": cand_prof,
        "personalized_recommendations_available": personalized_supported,
        "scope_notice": scope_notice,
        "total_active_live": len(all_dicts),
        "total_evaluated": len(decorated),
        "saved_live_job_ids": sorted(saved_ids),
        "timings_ms": timings,
        "search_meta": search_meta,
        "browse_specialties": browse_specialties,
        "sources": sources,
        "stale_warning": stale_warning,
        "official_portals": OFFICIAL_HEALTHCARE_PORTALS,
        "results": decorated[:limit],
    }


@router.get("/{live_job_id}")
def get_live_job_detail(
    live_job_id: int,
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate profile not found.")
    vacancy = db.query(LiveVacancy).filter(LiveVacancy.id == live_job_id).first()
    if not vacancy:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Live vacancy not found.")

    jd = _live_vacancy_to_job_dict(vacancy)
    state = profile_to_state(profile)
    matches, timings = match_candidate_to_jobs(state, [jd], include_tfidf=True)

    is_saved = (
        db.query(SavedLiveJob)
        .filter(SavedLiveJob.profile_id == profile.id, SavedLiveJob.live_vacancy_id == vacancy.id)
        .first()
        is not None
    )
    has_applied_externally = (
        db.query(ExternalTrackedApplication)
        .filter(ExternalTrackedApplication.profile_id == profile.id, ExternalTrackedApplication.live_vacancy_id == vacancy.id)
        .first()
        is not None
    )
    decorated = _decorate_live_match(
        matches[0],
        jd,
        is_saved=is_saved,
        has_applied_externally=has_applied_externally,
    )
    elig_detail = evaluate_job_eligibility(state, jd)
    return {
        **decorated,
        "vacancy_status": vacancy.status,
        "employer_requirements": [
            f"Clinical specialty: {vacancy.specialty}",
            (
                f"Experience mentioned: {vacancy.min_experience_years:g} year(s)"
                if vacancy.min_experience_years is not None
                else "Experience requirement: Not explicitly specified by employer"
            ),
            (
                f"Required / detected skills: {', '.join(jd['desired_skills'])}"
                if jd["desired_skills"]
                else "Clinical skills: Check official employer advert for detailed competencies"
            ),
        ],
        "statutory_requirements": elig_detail.get("missing_requirements") or elig_detail.get("met_requirements") or [],
        "timings_ms": timings,
    }


@router.post("/{live_job_id}/save")
def save_live_job(
    live_job_id: int,
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate profile not found.")
    vacancy = db.query(LiveVacancy).filter(LiveVacancy.id == live_job_id).first()
    if not vacancy:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Live vacancy not found.")

    existing = (
        db.query(SavedLiveJob)
        .filter(SavedLiveJob.profile_id == profile.id, SavedLiveJob.live_vacancy_id == vacancy.id)
        .first()
    )
    if not existing:
        db.add(SavedLiveJob(profile_id=profile.id, live_vacancy_id=vacancy.id))
        db.commit()
    return {"live_job_id": live_job_id, "saved": True}


@router.delete("/{live_job_id}/save")
def unsave_live_job(
    live_job_id: int,
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate profile not found.")
    existing = (
        db.query(SavedLiveJob)
        .filter(SavedLiveJob.profile_id == profile.id, SavedLiveJob.live_vacancy_id == live_job_id)
        .first()
    )
    if existing:
        db.delete(existing)
        db.commit()
    return {"live_job_id": live_job_id, "saved": False}
