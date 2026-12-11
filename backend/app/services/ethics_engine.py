from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models import Country, EthicalRecruitmentRule, Job, ProfessionalProfile


def evaluate_ethical_recruitment_context(
    db: Session,
    source_country_iso: Optional[str] = None,
    target_country_iso: Optional[str] = None,
    list_version: str = "2026",
) -> Dict[str, Any]:
    """
    WHO Health Workforce Support & Safeguards List (2026 Active: 36 Countries; 2023 Baseline: 55 Countries).
    Distinguishes active international recruitment restrictions (employer/agency level)
    from an individual candidate's autonomous right to seek employment abroad.
    """
    version = "2023" if str(list_version) == "2023" else "2026"
    rules = db.query(EthicalRecruitmentRule).all()
    safeguard_2026 = (
        db.query(Country)
        .filter(Country.who_safeguard_2026.is_(True))
        .order_by(Country.name.asc())
        .all()
    )
    safeguard_2023 = (
        db.query(Country)
        .filter(Country.who_safeguard_2023.is_(True))
        .order_by(Country.name.asc())
        .all()
    )
    safeguard_countries = safeguard_2023 if version == "2023" else safeguard_2026
    removed_in_2026 = [c for c in safeguard_2023 if not c.who_safeguard_2026]

    source_country = None
    if source_country_iso:
        source_country = db.query(Country).filter(Country.iso_code == source_country_iso.upper()).first()

    warnings: List[Dict[str, Any]] = []
    compliance_prompts: List[str] = [
        "Confirm zero recruitment fees are charged to healthcare candidates (WHO Global Code & Employer Pays Principle).",
        "Provide transparent contract, statutory licensing, and remuneration terms prior to relocation.",
        "Never auto-reject or downgrade an individual applicant based solely on nationality or country of origin.",
    ]

    active_recruitment_restricted = False
    exited_2026_notice: Optional[str] = None
    if source_country:
        is_listed_in_active_view = bool(source_country.who_safeguard_2023 if version == "2023" else source_country.who_safeguard_2026)
        if is_listed_in_active_view:
            active_recruitment_restricted = True
            warnings.append(
                {
                    "severity": "warning",
                    "code": "WHO_SAFEGUARD_SOURCE_COUNTRY",
                    "title": f"WHO {version} Safeguards List Country: {source_country.name} ({source_country.iso_code})",
                    "explanation": (
                        f"{source_country.name} ({source_country.who_region}) is included on the WHO Health Workforce Support and Safeguards List {version} "
                        "(threshold: health workforce density < 49 per 10,000 and UHC index < 55). "
                        "Employers should NOT conduct active recruitment drives targeting this country without an official government-to-government agreement."
                    ),
                    "individual_rights_note": (
                        "CRITICAL NON-DISCRIMINATION RULE: Individual professionals from safeguard-listed countries retain the right "
                        "to seek international employment independently. Do NOT automatically reject or penalize individual applicants."
                    ),
                    "source_url": source_country.data_source_url,
                    "review_date": source_country.review_date,
                }
            )
            compliance_prompts.insert(
                0,
                f"Verify whether candidate interest from {source_country.name} reflects independent individual application vs. active employer targeting, and document bilateral safeguard compliance if recruiting at scale.",
            )
        elif source_country.who_safeguard_2023 and not source_country.who_safeguard_2026:
            exited_2026_notice = (
                f"{source_country.name} ({source_country.iso_code}) exited the WHO Safeguards List in the 2026 update "
                "(down from 55 countries in 2023 to 36 in 2026) due to Universal Health Coverage service-index gains. "
                "Zero-fee ethical recruitment standards and non-discrimination rules still apply."
            )
            warnings.append(
                {
                    "severity": "info",
                    "code": "WHO_SAFEGUARD_EXITED_2026",
                    "title": f"Exited in WHO 2026 Update: {source_country.name} ({source_country.iso_code})",
                    "explanation": exited_2026_notice,
                    "individual_rights_note": "Zero recruitment fees and transparent employment contracts continue to apply under the WHO Global Code.",
                    "source_url": source_country.data_source_url,
                    "review_date": source_country.review_date,
                }
            )

    region_counts: Dict[str, int] = {}
    for c in safeguard_countries:
        region_counts[c.who_region] = region_counts.get(c.who_region, 0) + 1

    # Highlight workforce density context for target vs. safeguard pool
    all_countries = db.query(Country).order_by(Country.name.asc()).all()
    indicators = [
        {
            "iso_code": c.iso_code,
            "name": c.name,
            "who_safeguard_listed": bool(c.who_safeguard_2023 if version == "2023" else c.who_safeguard_2026),
            "who_safeguard_2023": bool(c.who_safeguard_2023),
            "who_safeguard_2026": bool(c.who_safeguard_2026),
            "who_region": c.who_region,
            "workforce_density_per_10k": c.workforce_density_per_10k,
            "physicians_per_10k": c.physicians_per_10k,
            "uhc_index": c.uhc_index,
            "workforce_stats_year": c.workforce_stats_year,
            "workforce_source_label": c.workforce_source_label,
            "source_url": c.data_source_url,
            "review_date": c.review_date,
        }
        for c in all_countries
    ]

    return {
        "list_version_viewed": version,
        "safeguard_list_count": len(safeguard_countries),
        "safeguard_list_2026_count": len(safeguard_2026),
        "safeguard_list_2023_count": len(safeguard_2023),
        "removed_in_2026": [
            {"iso_code": c.iso_code, "name": c.name, "who_region": c.who_region}
            for c in removed_in_2026
        ],
        "exited_2026_notice": exited_2026_notice,
        "region_breakdown": region_counts,
        "source_country_evaluated": source_country.iso_code if source_country else None,
        "active_recruitment_warning": active_recruitment_restricted,
        "warnings": warnings,
        "compliance_prompts": compliance_prompts,
        "policy_rules": [
            {
                "id": r.id,
                "country_code": r.country_code,
                "rule_type": r.rule_type,
                "severity": r.severity,
                "title": r.title,
                "guidance_text": r.guidance_text,
                "source_url": r.source_url,
                "review_date": r.review_date,
            }
            for r in rules
        ],
        "country_indicators": indicators,
    }


def evaluate_employer_ethical_alerts(db: Session, organization_id: int, list_version: str = "2026") -> Dict[str, Any]:
    """Generate organization-facing ethical compliance alerts based on open vacancies and applicant origins."""
    version = "2023" if str(list_version) == "2023" else "2026"
    jobs = db.query(Job).filter(Job.organization_id == organization_id).all()
    flagged_jobs = [j for j in jobs if j.fraud_risk_level in {"medium", "high"} or j.status == "flagged"]

    safeguard_col = Country.who_safeguard_2023 if version == "2023" else Country.who_safeguard_2026
    safeguard_profiles_count = (
        db.query(ProfessionalProfile)
        .join(Country, ProfessionalProfile.nationality_country_id == Country.id)
        .filter(safeguard_col.is_(True))
        .count()
    )

    alerts: List[Dict[str, Any]] = []
    if safeguard_profiles_count > 0:
        alerts.append(
            {
                "severity": "warning",
                "title": f"WHO {version} Safeguards Compliance Guidance Active",
                "message": (
                    f"The candidate pool includes {safeguard_profiles_count} profile(s) from WHO {version} Safeguards List countries. "
                    "Active recruitment campaigns in listed countries are discouraged without bilateral agreements, "
                    "while independent individual applications remain valid and protected against discrimination."
                ),
            }
        )
    if flagged_jobs:
        alerts.append(
            {
                "severity": "danger",
                "title": f"{len(flagged_jobs)} Organization Vacancy Listing(s) Triggered Risk Screening",
                "message": "Review flagged listing text to ensure zero candidate fees and clear licensing requirements.",
            }
        )

    base = evaluate_ethical_recruitment_context(db, list_version=version)
    base["organization_alerts"] = alerts
    return base
