import json
import re
from typing import Any, Dict, Tuple

from app.models import Job, ProfessionalProfile


def clean_display_title(raw_title: str) -> str:
    """Strip internal synthetic tags and jurisdiction codes from user-facing job titles."""
    t = re.sub(r"^Synthetic Fraud-Test Vacancy #\d+:\s*", "", raw_title or "").strip()
    t = re.sub(r"\s*\[Synthetic #\d+\]\s*", " ", t)
    t = re.sub(r"\s*\((?:UK-NMC|DE-FED|AE-DHA|AE-DOH|AE-MOHAP|AE-SHA)\)\s*", " ", t)
    return re.sub(r"\s{2,}", " ", t).strip()


def derive_city_region(title: str, description: str, jurisdiction_code: str, country_iso: str) -> str:
    """Derive a clear human-readable city or regional location from database metadata."""
    text = f"{title} {description}".lower()
    if "london" in text:
        return "London, UK"
    if "berlin" in text:
        return "Berlin, Germany"
    mapping = {
        "UK-NMC": "United Kingdom (Multiple Locations)",
        "DE-FED": "Germany (All Federal States)",
        "AE-DHA": "Dubai, UAE",
        "AE-DOH": "Abu Dhabi & Al Ain, UAE",
        "AE-MOHAP": "Northern Emirates, UAE",
        "AE-SHA": "Sharjah, UAE",
    }
    if jurisdiction_code in mapping:
        return mapping[jurisdiction_code]
    return {"UK": "United Kingdom", "DE": "Germany", "AE": "United Arab Emirates"}.get(country_iso, country_iso)


def derive_employment_type(title: str, description: str) -> str:
    """Extract employment type when explicitly stated in DB listing text, otherwise Not specified."""
    text = f"{title} {description}".lower()
    if "part-time" in text or "part time" in text:
        return "Part-time"
    if "contract" in text or "locum" in text or "temporary" in text:
        return "Contract"
    if "full-time" in text or "full time" in text:
        return "Full-time"
    return "Not specified"


def derive_salary_band(salary_range: str) -> Tuple[str, float | None]:
    """Parse approximate annual USD salary for database range filtering without altering display text."""
    text = (salary_range or "").upper()
    nums = [float(n.replace(",", "")) for n in re.findall(r"\d[\d,]*(?:\.\d+)?", text)]
    if not nums:
        return "unspecified", None

    avg = sum(nums[:2]) / min(len(nums), 2)
    is_monthly = "/ MO" in text or "/MO" in text or "MONTH" in text
    annual = avg * 12.0 if is_monthly else avg

    # Approximate conversion solely for multi-currency salary filter bucketing
    if "GBP" in text or "£" in text:
        annual_usd = annual * 1.27
    elif "EUR" in text or "€" in text:
        annual_usd = annual * 1.09
    elif "AED" in text:
        annual_usd = annual * 0.272
    else:
        annual_usd = annual

    if annual_usd < 36000:
        return "under_36k", round(annual_usd, 0)
    if annual_usd <= 52000:
        return "36k_to_52k", round(annual_usd, 0)
    return "over_52k", round(annual_usd, 0)


def normalize_facility_type(org_type: str) -> str:
    raw = (org_type or "").strip()
    if raw == "Synthetic Healthcare Facility":
        return "General Hospital"
    return raw or "Healthcare Facility"


def profile_to_state(profile: ProfessionalProfile) -> Dict[str, Any]:
    """Convert a ProfessionalProfile ORM entity to a canonical dictionary for AI engines."""
    extracted_raw = json.loads(profile.resume_extracted_json or "{}")
    if profile.years_experience is None:
        exp_status = "not_specified"
    elif float(profile.years_experience) == 0.0 and not profile.experiences:
        exp_status = "none_stated"
    else:
        exp_status = "specified"

    return {
        "profile_id": profile.id,
        "display_name": profile.display_name,
        "nationality_iso": profile.nationality_country.iso_code if profile.nationality_country else "",
        "nationality_name": profile.nationality_country.name if profile.nationality_country else "",
        "nationality_who_safeguard": bool(
            profile.nationality_country and profile.nationality_country.who_safeguard_listed
        ),
        "current_country_iso": profile.current_country.iso_code if profile.current_country else "",
        "current_country_name": profile.current_country.name if profile.current_country else "",
        "current_country_who_safeguard": bool(
            profile.current_country and profile.current_country.who_safeguard_listed
        ),
        "profession": profile.profession,
        "domain_supported_for_licensing": profile.profession == "Registered Nurse",
        "years_experience": profile.years_experience,
        "experience_status": exp_status,
        "specialization": profile.specialization,
        "summary": profile.summary,
        "budget_usd": profile.budget_usd,
        "available_weeks": profile.available_weeks,
        "preferred_countries": json.loads(profile.preferred_countries_json or "[]"),
        "language_proficiency": json.loads(profile.language_proficiency_json or "{}"),
        "exam_status": json.loads(profile.exam_status_json or "{}"),
        "registration_status": json.loads(profile.registration_status_json or "{}"),
        "skills": [ps.skill.name for ps in profile.skills if ps.skill],
        "technical_skills": extracted_raw.get("technical_skills", []) if isinstance(extracted_raw, dict) else [],
        "general_skills": extracted_raw.get("general_skills", []) if isinstance(extracted_raw, dict) else [],
        "qualifications": [
            {
                "id": q.id,
                "degree_title": q.degree_title,
                "institution": q.institution,
                "country": q.country,
                "completion_year": q.completion_year,
                "duration_years": q.duration_years,
                "is_verified": q.is_verified,
            }
            for q in profile.qualifications
        ],
        "certifications": [c.name for c in profile.certifications],
        "certifications_detail": [
            {
                "id": c.id,
                "name": c.name,
                "issuing_body": c.issuing_body,
                "issue_year": c.issue_year,
                "is_verified": c.is_verified,
            }
            for c in profile.certifications
        ],
        "experiences": [
            {
                "id": e.id,
                "job_title": e.job_title,
                "facility_name": e.facility_name,
                "country": e.country,
                "specialty": e.specialty,
                "start_date": e.start_date,
                "end_date": e.end_date,
                "years_duration": e.years_duration,
                "is_verified": e.is_verified,
            }
            for e in profile.experiences
        ],
        "resume_reviewed": profile.resume_reviewed,
        "resume_extracted": extracted_raw,
        "is_synthetic": profile.is_synthetic,
    }


def job_to_dict(job: Job) -> Dict[str, Any]:
    desired_skills = [r.requirement_value for r in job.requirements if r.requirement_type == "skill"]
    mandatory_reqs = [
        {"type": r.requirement_type, "value": r.requirement_value}
        for r in job.requirements
        if r.is_mandatory
    ]
    country_iso = job.country.iso_code if job.country else ""
    jur_code = job.jurisdiction.code if job.jurisdiction else ""
    org_type = job.organization.org_type if job.organization else ""
    salary_band, salary_approx_usd = derive_salary_band(job.salary_range)
    return {
        "id": job.id,
        "organization_id": job.organization_id,
        "organization_name": job.organization.name if job.organization else "",
        "organization_verified": bool(job.organization and job.organization.verification_status == "verified"),
        "facility_type": normalize_facility_type(org_type),
        "country_iso": country_iso,
        "country_name": job.country.name if job.country else "",
        "jurisdiction_code": jur_code,
        "jurisdiction_name": job.jurisdiction.name if job.jurisdiction else "",
        "city_region": derive_city_region(job.title, job.description, jur_code, country_iso),
        "professional_role": "Registered Nurse",
        "title": job.title,
        "display_title": clean_display_title(job.title),
        "specialty": job.specialty,
        "description": job.description,
        "min_experience_years": job.min_experience_years,
        "required_language": job.required_language,
        "required_license": job.required_license,
        "salary_range": job.salary_range,
        "salary_band": salary_band,
        "salary_approx_usd": salary_approx_usd,
        "employment_type": derive_employment_type(job.title, job.description),
        "visa_sponsorship": job.visa_sponsorship,
        "relocation_support": job.relocation_support,
        "status": job.status,
        "fraud_risk_score": job.fraud_risk_score,
        "fraud_risk_level": job.fraud_risk_level,
        "fraud_flags": json.loads(job.fraud_flags_json or "[]"),
        "desired_skills": desired_skills,
        "mandatory_requirements": mandatory_reqs,
        "is_synthetic": job.is_synthetic,
        "created_at": job.created_at.isoformat() if job.created_at else "",
    }
