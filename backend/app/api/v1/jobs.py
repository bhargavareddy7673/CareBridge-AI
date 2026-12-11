import json
import re
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.audit import record_audit_log
from app.core.database import get_db
from app.core.security import get_current_user, require_role
from app.models import (
    Application,
    Country,
    Employer,
    Job,
    JobRequirement,
    Jurisdiction,
    Organization,
    ProfessionalProfile,
    SavedJob,
    User,
)
from app.schemas.job import JobCreateRequest, JobUpdateRequest, OrganizationUpdateRequest
from app.services.eligibility_engine import evaluate_job_eligibility
from app.services.fraud_screening import screen_job_fraud_risk
from app.services.job_search import (
    build_search_suggestions,
    get_browse_specialties,
    search_jobs_ranked,
)
from app.services.matching_engine import match_candidate_to_jobs
from app.services.profile_serializer import job_to_dict, profile_to_state

router = APIRouter(prefix="/jobs", tags=["Vacancies & Hybrid AI Matching"])


def _apply_job_dict_filters_with_meta(
    job_dicts: List[Dict[str, Any]],
    *,
    role: Optional[str] = None,
    specialty: Optional[str] = None,
    country_iso: Optional[str] = None,
    city_region: Optional[str] = None,
    facility_type: Optional[str] = None,
    experience_level: Optional[str] = None,
    salary_band: Optional[str] = None,
    employment_type: Optional[str] = None,
    visa_sponsorship: Optional[bool] = None,
    search: Optional[str] = None,
    saved_ids: Optional[set[int]] = None,
    saved_only: bool = False,
) -> tuple[List[Dict[str, Any]], Dict[str, Any]]:
    filtered = list(job_dicts)
    if role and role.strip() and role.strip().lower() not in {"all", "registered nurse"}:
        # Currently validated database coverage holds Registered Nurse positions only
        return [], {
            "query": (search or "").strip(),
            "interpreted_terms": [],
            "corrected_terms": {},
            "unsupported_role_detected": role.strip(),
            "match_mode": "unsupported_role",
            "did_you_mean": [],
            "related_specialties": get_browse_specialties(job_dicts)[:5],
            "unfiltered_search_count": 0,
        }
    if country_iso:
        c_up = country_iso.upper()
        filtered = [j for j in filtered if j["country_iso"].upper() == c_up]
    if city_region:
        cr = city_region.strip().lower()
        filtered = [j for j in filtered if cr in j.get("city_region", "").lower()]
    if specialty:
        sp = specialty.strip().lower()
        filtered = [j for j in filtered if sp in j.get("specialty", "").lower()]
    if facility_type:
        ft = facility_type.strip().lower()
        filtered = [j for j in filtered if ft == j.get("facility_type", "").lower()]
    if experience_level:
        el = experience_level.strip().lower()
        if el == "entry":
            filtered = [j for j in filtered if float(j.get("min_experience_years") or 0) <= 1.0]
        elif el == "mid":
            filtered = [j for j in filtered if 1.5 <= float(j.get("min_experience_years") or 0) <= 3.5]
        elif el == "senior":
            filtered = [j for j in filtered if float(j.get("min_experience_years") or 0) >= 4.0]
    if salary_band:
        sb = salary_band.strip().lower()
        filtered = [j for j in filtered if j.get("salary_band") == sb]
    if employment_type:
        et = employment_type.strip().lower()
        filtered = [j for j in filtered if j.get("employment_type", "").lower() == et]
    if visa_sponsorship is not None:
        filtered = [j for j in filtered if bool(j.get("visa_sponsorship")) is visa_sponsorship]
    if saved_only and saved_ids is not None:
        filtered = [j for j in filtered if j["id"] in saved_ids]

    filtered, meta = search_jobs_ranked(filtered, search or "", all_open_job_dicts=job_dicts)
    if not filtered and search and search.strip() and not meta.get("unsupported_role_detected"):
        unfiltered_hits, _ = search_jobs_ranked(list(job_dicts), search, all_open_job_dicts=job_dicts)
        meta["unfiltered_search_count"] = len(unfiltered_hits)
    else:
        meta["unfiltered_search_count"] = len(filtered)
    return filtered, meta


def _apply_job_dict_filters(
    job_dicts: List[Dict[str, Any]],
    **kwargs: Any,
) -> List[Dict[str, Any]]:
    filtered, _ = _apply_job_dict_filters_with_meta(job_dicts, **kwargs)
    return filtered


@router.get("")
def list_jobs(
    country_iso: Optional[str] = None,
    jurisdiction_code: Optional[str] = None,
    city_region: Optional[str] = None,
    role: Optional[str] = None,
    specialty: Optional[str] = None,
    facility_type: Optional[str] = None,
    experience_level: Optional[str] = None,
    salary_band: Optional[str] = None,
    employment_type: Optional[str] = None,
    visa_sponsorship: Optional[bool] = None,
    search: Optional[str] = None,
    include_flagged: bool = False,
    limit: int = Query(default=50, ge=1, le=250),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    q = db.query(Job)
    if not include_flagged:
        q = q.filter(Job.status == "open")
    if country_iso:
        c = db.query(Country).filter(Country.iso_code == country_iso.upper()).first()
        if c:
            q = q.filter(Job.country_id == c.id)
    if jurisdiction_code:
        j = db.query(Jurisdiction).filter(Jurisdiction.code == jurisdiction_code.upper()).first()
        if j:
            q = q.filter(Job.jurisdiction_id == j.id)

    all_dicts = [job_to_dict(j) for j in q.order_by(Job.created_at.desc()).all()]
    filtered = _apply_job_dict_filters(
        all_dicts,
        role=role,
        specialty=specialty,
        country_iso=country_iso,
        city_region=city_region,
        facility_type=facility_type,
        experience_level=experience_level,
        salary_band=salary_band,
        employment_type=employment_type,
        visa_sponsorship=visa_sponsorship,
        search=search,
    )
    return filtered[:limit]


@router.get("/filter-options")
def get_job_filter_options(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Return actual database-backed filter values alongside supported vs. planned roles."""
    open_jobs = db.query(Job).filter(Job.status == "open").all()
    dicts = [job_to_dict(j) for j in open_jobs]

    countries = sorted({(d["country_iso"], d["country_name"]) for d in dicts if d["country_iso"]})
    cities_by_country: Dict[str, List[str]] = {}
    for d in dicts:
        c = d["country_iso"]
        city = d["city_region"]
        if c and city:
            cities_by_country.setdefault(c, [])
            if city not in cities_by_country[c]:
                cities_by_country[c].append(city)
    for c in cities_by_country:
        cities_by_country[c].sort()

    specialties = sorted({d["specialty"] for d in dicts if d["specialty"]})
    specialties_with_counts = get_browse_specialties(dicts)
    facility_types = sorted({d["facility_type"] for d in dicts if d["facility_type"]})
    employment_types = sorted({d["employment_type"] for d in dicts if d["employment_type"]})

    return {
        "roles": [
            {"value": "Registered Nurse", "label": "Registered Nurse", "supported": True, "open_count": len(dicts)},
            {"value": "Doctor", "label": "Doctor (Coming Soon)", "supported": False, "open_count": 0},
            {"value": "Pharmacist", "label": "Pharmacist (Coming Soon)", "supported": False, "open_count": 0},
            {"value": "Physiotherapist", "label": "Physiotherapist (Coming Soon)", "supported": False, "open_count": 0},
            {"value": "Laboratory Technician", "label": "Laboratory Technician (Coming Soon)", "supported": False, "open_count": 0},
            {"value": "Radiology Technician", "label": "Radiology Technician (Coming Soon)", "supported": False, "open_count": 0},
            {
                "value": "Other Allied Healthcare Professionals",
                "label": "Other Allied Healthcare Professionals (Coming Soon)",
                "supported": False,
                "open_count": 0,
            },
        ],
        "specialties_by_role": {
            "Registered Nurse": specialties,
            "Doctor": ["Internal Medicine (Future Expansion)", "Emergency Medicine (Future Expansion)", "Anesthesiology (Future Expansion)"],
            "Pharmacist": ["Clinical Pharmacy (Future Expansion)", "Hospital Pharmacy (Future Expansion)"],
            "Physiotherapist": ["Musculoskeletal Rehabilitation (Future Expansion)", "Neurological Rehab (Future Expansion)"],
            "Laboratory Technician": ["Hematology & Microbiology (Future Expansion)", "Clinical Chemistry (Future Expansion)"],
            "Radiology Technician": ["Diagnostic Imaging (Future Expansion)", "CT / MRI Technologist (Future Expansion)"],
            "Other Allied Healthcare Professionals": ["Respiratory Therapy (Future Expansion)", "Midwifery & Allied Care (Future Expansion)"],
        },
        "specialties_with_counts": specialties_with_counts,
        "countries": [{"iso_code": iso, "name": name} for iso, name in countries],
        "cities_by_country": cities_by_country,
        "facility_types": facility_types,
        "employment_types": employment_types,
        "visa_sponsorship_available_count": sum(1 for d in dicts if d["visa_sponsorship"]),
        "total_open_jobs": len(dicts),
    }


@router.get("/search-suggestions")
def get_job_search_suggestions(
    q: str = Query(default=""),
    country_iso: Optional[str] = None,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Return real database-driven grouped autocomplete suggestions for Find Jobs."""
    open_jobs = db.query(Job).filter(Job.status == "open").all()
    dicts = [job_to_dict(j) for j in open_jobs]
    payload = build_search_suggestions(dicts, query=q, country_iso=country_iso)
    payload["browse_specialties"] = get_browse_specialties(dicts)
    return payload


def _salary_sort_value(salary_range: str) -> float:
    nums = [float(n.replace(",", "")) for n in re.findall(r"\d[\d,]*", salary_range or "")]
    if not nums:
        return 0.0
    upper = salary_range.upper()
    factor = 1.25 if "GBP" in upper else 1.08 if "EUR" in upper else 0.27 if "AED" in upper else 1.0
    return max(nums) * factor


@router.get("/matched")
def get_matched_jobs_for_candidate(
    country_iso: Optional[str] = None,
    city_region: Optional[str] = None,
    role: Optional[str] = None,
    specialty: Optional[str] = None,
    facility_type: Optional[str] = None,
    experience_level: Optional[str] = None,
    salary_band: Optional[str] = None,
    employment_type: Optional[str] = None,
    eligibility_status: Optional[str] = None,
    visa_sponsorship: Optional[bool] = None,
    search: Optional[str] = None,
    sort_by: str = Query(default="recommended"),
    saved_only: bool = False,
    recommended_only: bool = False,
    include_flagged: bool = True,
    limit: int = Query(default=25, ge=1, le=200),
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

    if recommended_only and not personalized_supported:
        return {
            "candidate_display_name": profile.display_name,
            "candidate_profession": cand_prof,
            "personalized_recommendations_available": False,
            "scope_notice": scope_notice,
            "total_evaluated": 0,
            "saved_job_ids": [],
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
            "results": [],
        }

    saved_ids = {
        s.job_id
        for s in db.query(SavedJob.job_id).filter(SavedJob.profile_id == profile.id).all()
    }
    applied_ids = {
        a.job_id
        for a in db.query(Application.job_id).filter(Application.profile_id == profile.id).all()
    }

    q = db.query(Job).filter(Job.status.in_(["open", "flagged"] if include_flagged else ["open"]))
    all_job_dicts = [job_to_dict(j) for j in q.all()]
    job_dicts, search_meta = _apply_job_dict_filters_with_meta(
        all_job_dicts,
        role=role,
        specialty=specialty,
        country_iso=country_iso,
        city_region=city_region,
        facility_type=facility_type,
        experience_level=experience_level,
        salary_band=salary_band,
        employment_type=employment_type,
        visa_sponsorship=visa_sponsorship,
        search=search,
        saved_ids=saved_ids,
        saved_only=saved_only,
    )
    search_scores = {j["id"]: float(j.get("_search_score") or 0.0) for j in job_dicts}

    state = profile_to_state(profile)
    matches, timings = match_candidate_to_jobs(state, job_dicts, include_tfidf=True)

    if eligibility_status:
        es = eligibility_status.strip().upper()
        matches = [m for m in matches if m["eligibility_status"] == es]

    for m in matches:
        m["is_saved"] = m["job_id"] in saved_ids
        m["has_applied"] = m["job_id"] in applied_ids
        m["search_relevance"] = search_scores.get(m["job_id"], 0.0)

    sb = (sort_by or "recommended").strip().lower()
    rank_map = {"ELIGIBLE": 0, "PARTIALLY_ELIGIBLE_PENDING": 1, "UNKNOWN": 2, "INELIGIBLE": 3, "ASSESSMENT_UNAVAILABLE": 4}
    if sb == "match_desc":
        matches.sort(key=lambda m: float(m.get("semantic_score") or 0), reverse=True)
    elif sb == "experience_asc":
        matches.sort(key=lambda m: (float(m.get("min_experience_years") or 0), -float(m.get("semantic_score") or 0)))
    elif sb == "salary_desc":
        matches.sort(key=lambda m: (_salary_sort_value(m.get("salary_range", "")), float(m.get("semantic_score") or 0)), reverse=True)
    elif sb == "eligible_first":
        matches.sort(key=lambda m: (rank_map.get(m.get("eligibility_status", ""), 5), -float(m.get("semantic_score") or 0)))
    elif search and search.strip():
        # Prioritize exact and relevant search matches when searching under Recommended sort
        matches.sort(
            key=lambda m: (
                -float(m.get("search_relevance") or 0),
                rank_map.get(m.get("eligibility_status", ""), 5),
                -float(m.get("semantic_score") or 0),
            )
        )

    for m in matches:
        m["is_recommended_for_profile"] = personalized_supported

    return {
        "candidate_display_name": profile.display_name,
        "candidate_profession": cand_prof,
        "personalized_recommendations_available": personalized_supported,
        "scope_notice": scope_notice,
        "total_evaluated": len(matches),
        "saved_job_ids": sorted(saved_ids),
        "timings_ms": timings,
        "search_meta": search_meta,
        "results": matches[:limit],
    }


@router.get("/saved")
def list_saved_jobs(
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        return []
    rows = db.query(SavedJob).filter(SavedJob.profile_id == profile.id).order_by(SavedJob.created_at.desc()).all()
    return [{"saved_at": r.created_at.isoformat(), **job_to_dict(r.job)} for r in rows if r.job]


@router.get("/employer/organization")
def get_employer_organization(
    current_user: User = Depends(require_role("employer")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    emp = db.query(Employer).filter(Employer.user_id == current_user.id).first()
    if not emp or not emp.organization:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employer organization not found.")
    org = emp.organization
    return {
        "id": org.id,
        "name": org.name,
        "country_iso": org.country.iso_code if org.country else "",
        "country_name": org.country.name if org.country else "",
        "jurisdiction_code": org.jurisdiction.code if org.jurisdiction else "",
        "org_type": org.org_type,
        "registration_number": org.registration_number,
        "website": org.website,
        "contact_email": org.contact_email,
        "verification_status": org.verification_status,
        "verification_notes": org.verification_notes,
        "is_synthetic": org.is_synthetic,
    }


@router.put("/employer/organization")
def update_employer_organization(
    payload: OrganizationUpdateRequest,
    request: Request,
    current_user: User = Depends(require_role("employer")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    emp = db.query(Employer).filter(Employer.user_id == current_user.id).first()
    if not emp or not emp.organization:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Organization not found.")
    org = emp.organization
    if payload.name is not None:
        org.name = payload.name.strip()
    if payload.org_type is not None:
        org.org_type = payload.org_type.strip()
    if payload.registration_number is not None:
        org.registration_number = payload.registration_number.strip()
    if payload.website is not None:
        org.website = payload.website.strip()
    if payload.contact_email is not None:
        org.contact_email = payload.contact_email.strip()
    if payload.country_iso is not None:
        c = db.query(Country).filter(Country.iso_code == payload.country_iso.upper()).first()
        if c:
            org.country_id = c.id
    if payload.jurisdiction_code is not None:
        j = db.query(Jurisdiction).filter(Jurisdiction.code == payload.jurisdiction_code.upper()).first()
        if j:
            org.jurisdiction_id = j.id
    db.commit()
    db.refresh(org)
    record_audit_log(
        db,
        action="ORGANIZATION_UPDATED",
        resource_type="organization",
        resource_id=str(org.id),
        user_id=current_user.id,
        ip_address=request.client.host if request.client else "local",
    )
    return get_employer_organization(current_user=current_user, db=db)


@router.get("/employer/mine")
def list_employer_jobs(
    current_user: User = Depends(require_role("employer")),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    emp = db.query(Employer).filter(Employer.user_id == current_user.id).first()
    if not emp:
        return []
    jobs = db.query(Job).filter(Job.organization_id == emp.organization_id).order_by(Job.created_at.desc()).all()
    return [job_to_dict(j) for j in jobs]


@router.get("/employer/candidates")
def search_candidates_for_employer(
    job_id: Optional[int] = None,
    specialty: Optional[str] = None,
    eligibility_status: Optional[str] = None,
    min_experience: Optional[float] = None,
    search: Optional[str] = None,
    limit: int = Query(default=25, ge=1, le=100),
    current_user: User = Depends(require_role("employer")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """
    Explainable candidate search for employers.
    Evaluates semantic alignment and statutory eligibility WITHOUT discriminating by nationality
    or penalizing candidates from WHO Safeguards countries.
    """
    emp = db.query(Employer).filter(Employer.user_id == current_user.id).first()
    target_job = None
    if job_id:
        target_job = db.query(Job).filter(Job.id == job_id).first()
        if not target_job:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found.")
    elif emp:
        target_job = db.query(Job).filter(Job.organization_id == emp.organization_id).first()

    q = db.query(ProfessionalProfile).filter(ProfessionalProfile.profession == "Registered Nurse")
    if current_user.is_demo:
        # Isolate public demo accounts from viewing real registered users' profiles
        q = q.filter(ProfessionalProfile.is_synthetic.is_(True))
    if specialty:
        q = q.filter(ProfessionalProfile.specialization.ilike(f"%{specialty}%"))
    if min_experience is not None:
        q = q.filter(ProfessionalProfile.years_experience.isnot(None), ProfessionalProfile.years_experience >= min_experience)
    profiles = q.limit(120).all()

    job_dict = job_to_dict(target_job) if target_job else {
        "id": 0,
        "title": "Registered Nurse — International ICU",
        "display_title": "Registered Nurse — International ICU",
        "country_iso": emp.organization.country.iso_code if emp and emp.organization and emp.organization.country else "UK",
        "country_name": emp.organization.country.name if emp and emp.organization and emp.organization.country else "United Kingdom",
        "jurisdiction_code": emp.organization.jurisdiction.code if emp and emp.organization and emp.organization.jurisdiction else "UK-NMC",
        "specialty": specialty or "Critical Care & ICU Nursing",
        "min_experience_years": 2.0,
        "required_language": "Official authority language threshold",
        "required_license": "Jurisdiction RN License",
        "description": "Registered Nurse clinical care, patient safety, medication management, and ICU monitoring.",
        "desired_skills": ["Critical Care & ICU Monitoring", "Medication Administration & IV Therapy"],
    }

    search_lower = search.strip().lower() if search and search.strip() else ""
    ranked: List[Dict[str, Any]] = []
    for prof in profiles:
        state = profile_to_state(prof)
        if search_lower:
            haystack = " ".join([
                prof.display_name or "",
                prof.specialization or "",
                " ".join(state["skills"]),
                " ".join(q_item["degree_title"] for q_item in state["qualifications"]),
            ]).lower()
            if search_lower not in haystack:
                continue
        matches, _ = match_candidate_to_jobs(state, [job_dict], include_tfidf=False)
        m = matches[0]
        if eligibility_status and m["eligibility_status"] != eligibility_status.strip().upper():
            continue
        ranked.append(
            {
                "profile_id": prof.id,
                "display_name": prof.display_name,
                "profession": prof.profession,
                "specialization": prof.specialization,
                "years_experience": prof.years_experience,
                "skills": state["skills"],
                "qualifications": [q["degree_title"] for q in state["qualifications"]],
                "semantic_score": m["semantic_score"],
                "eligibility_status": m["eligibility_status"],
                "met_requirements": m["met_requirements"],
                "missing_requirements": m["missing_requirements"],
                "reasons": m["reasons"],
                "is_synthetic": prof.is_synthetic,
                "ethical_note": (
                    "Candidate originates from a WHO Safeguards country; individual mobility rights respected "
                    "— active bulk recruitment campaigns are subject to WHO Global Code review."
                    if state["nationality_who_safeguard"]
                    else None
                ),
            }
        )

    ranked.sort(key=lambda r: (r["eligibility_status"] == "ELIGIBLE", r["semantic_score"]), reverse=True)
    return {
        "target_job_title": job_dict["title"],
        "target_job_display_title": job_dict.get("display_title", job_dict["title"]),
        "target_jurisdiction": job_dict["jurisdiction_code"],
        "candidates": ranked[:limit],
    }


@router.get("/{job_id}")
def get_job_details(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(lambda: None),
) -> Dict[str, Any]:
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found.")
    return job_to_dict(job)


@router.get("/{job_id}/evaluate")
def evaluate_job_for_candidate(
    job_id: int,
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found.")
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate profile not found.")
    state = profile_to_state(profile)
    matches, timings = match_candidate_to_jobs(state, [job_to_dict(job)], include_tfidf=True)
    is_saved = db.query(SavedJob).filter(SavedJob.profile_id == profile.id, SavedJob.job_id == job.id).first() is not None
    has_applied = db.query(Application).filter(Application.profile_id == profile.id, Application.job_id == job.id).first() is not None
    return {
        "job": job_to_dict(job),
        "evaluation": {**matches[0], "is_saved": is_saved, "has_applied": has_applied},
        "timings_ms": timings,
    }


@router.post("/{job_id}/save", status_code=status.HTTP_201_CREATED)
def save_job_for_candidate(
    job_id: int,
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found.")
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate profile not found.")
    existing = db.query(SavedJob).filter(SavedJob.profile_id == profile.id, SavedJob.job_id == job.id).first()
    if not existing:
        db.add(SavedJob(profile_id=profile.id, job_id=job.id))
        db.commit()
    return {"job_id": job.id, "saved": True}


@router.delete("/{job_id}/save")
def unsave_job_for_candidate(
    job_id: int,
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate profile not found.")
    db.query(SavedJob).filter(SavedJob.profile_id == profile.id, SavedJob.job_id == job_id).delete()
    db.commit()
    return {"job_id": job_id, "saved": False}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_job(
    payload: JobCreateRequest,
    request: Request,
    current_user: User = Depends(require_role("employer")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    emp = db.query(Employer).filter(Employer.user_id == current_user.id).first()
    if not emp or not emp.organization:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Employer organization record missing.")

    country = db.query(Country).filter(Country.iso_code == payload.country_iso.upper()).first()
    if not country:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid country_iso.")

    jurisdiction = None
    if payload.jurisdiction_code:
        jurisdiction = db.query(Jurisdiction).filter(Jurisdiction.code == payload.jurisdiction_code.upper()).first()
    if not jurisdiction:
        jurisdiction = db.query(Jurisdiction).filter(Jurisdiction.country_id == country.id).first()

    org = emp.organization
    screening = screen_job_fraud_risk(
        title=payload.title,
        description=payload.description,
        required_license=payload.required_license,
        salary_range=payload.salary_range,
        organization_verification_status=org.verification_status,
        contact_email=org.contact_email,
    )

    job_status = "flagged" if screening["fraud_risk_level"] == "high" else "open"

    job = Job(
        organization_id=org.id,
        employer_id=emp.id,
        country_id=country.id,
        jurisdiction_id=jurisdiction.id if jurisdiction else None,
        title=payload.title.strip(),
        specialty=payload.specialty.strip(),
        description=payload.description.strip(),
        min_experience_years=payload.min_experience_years,
        required_language=payload.required_language.strip(),
        required_license=payload.required_license.strip(),
        salary_range=payload.salary_range.strip(),
        visa_sponsorship=payload.visa_sponsorship,
        relocation_support=payload.relocation_support,
        status=job_status,
        fraud_risk_score=screening["fraud_risk_score"],
        fraud_risk_level=screening["fraud_risk_level"],
        fraud_flags_json=json.dumps(screening["flags"]),
        is_synthetic=False,
    )
    db.add(job)
    db.flush()

    for req_val in payload.mandatory_requirements:
        db.add(JobRequirement(job_id=job.id, requirement_type="mandatory", requirement_value=req_val, is_mandatory=True))
    for sk in payload.desired_skills:
        db.add(JobRequirement(job_id=job.id, requirement_type="skill", requirement_value=sk, is_mandatory=False))

    db.commit()
    db.refresh(job)
    record_audit_log(
        db,
        action="JOB_CREATED",
        resource_type="job",
        resource_id=str(job.id),
        user_id=current_user.id,
        details={"status": job_status, "fraud_risk_level": screening["fraud_risk_level"]},
        ip_address=request.client.host if request.client else "local",
    )
    return job_to_dict(job)


@router.patch("/{job_id}")
def update_job(
    job_id: int,
    payload: JobUpdateRequest,
    request: Request,
    current_user: User = Depends(require_role("employer", "admin")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found.")

    if current_user.is_demo and not job.is_synthetic:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo accounts cannot modify non-synthetic employer vacancies.",
        )

    if current_user.role.name == "employer":
        emp = db.query(Employer).filter(Employer.user_id == current_user.id).first()
        if not emp or job.organization_id != emp.organization_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot edit another organization's vacancy.")

    if payload.title is not None:
        job.title = payload.title.strip()
    if payload.specialty is not None:
        job.specialty = payload.specialty.strip()
    if payload.description is not None:
        job.description = payload.description.strip()
    if payload.min_experience_years is not None:
        job.min_experience_years = payload.min_experience_years
    if payload.required_language is not None:
        job.required_language = payload.required_language.strip()
    if payload.required_license is not None:
        job.required_license = payload.required_license.strip()
    if payload.salary_range is not None:
        job.salary_range = payload.salary_range.strip()
    if payload.status is not None:
        job.status = payload.status

    db.commit()
    db.refresh(job)
    record_audit_log(
        db,
        action="JOB_UPDATED",
        resource_type="job",
        resource_id=str(job.id),
        user_id=current_user.id,
        ip_address=request.client.host if request.client else "local",
    )
    return job_to_dict(job)
