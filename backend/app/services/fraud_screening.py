import re
from typing import Any, Dict, List


def screen_job_fraud_risk(
    title: str,
    description: str,
    required_license: str,
    salary_range: str,
    organization_verification_status: str,
    contact_email: str,
) -> Dict[str, Any]:
    """
    Explainable rule-based recruitment fraud risk screener.
    Distinguishes suspicious signals from confirmed fraud; never accuses an org of confirmed fraud automatically.
    """
    combined = f"{title} {description} {required_license} {salary_range}".lower()
    flags: List[Dict[str, Any]] = []
    score = 0.0

    # 1. Upfront candidate fees (violates ethical recruitment & high fraud indicator)
    fee_matches = re.findall(
        r"\b(upfront fee|processing fee|pay deposit|registration deposit|wire transfer|western union|candidate pays fee|training deposit)\b",
        combined,
    )
    if fee_matches:
        score += 0.45
        flags.append(
            {
                "code": "UPFRONT_FEE",
                "title": "Possible Upfront Fee Request",
                "weight": 0.45,
                "explanation": f"Listing text contains payment terms ({', '.join(sorted(set(fee_matches)))}) that may violate ethical zero-fee recruitment standards.",
            }
        )

    # 2. Unrealistic visa / bypass licensing claims
    guarantee_matches = re.findall(
        r"\b(100% guaranteed|guaranteed visa|no exam required|instant license|bypass nmc|bypass dataflow|skip exam)\b",
        combined,
    )
    if guarantee_matches:
        score += 0.30
        flags.append(
            {
                "code": "UNREALISTIC_GUARANTEE",
                "title": "Unrealistic Licensing or Visa Guarantee",
                "weight": 0.30,
                "explanation": f"Contains claims ({', '.join(sorted(set(guarantee_matches)))}) contradicting statutory licensing authority rules.",
            }
        )

    # 3. Unverified organization
    if organization_verification_status != "verified":
        score += 0.20
        flags.append(
            {
                "code": "UNVERIFIED_ORG",
                "title": "Organization Verification Pending",
                "weight": 0.20,
                "explanation": f"Organization verification status is '{organization_verification_status}'. Admin verification is incomplete.",
            }
        )

    # 4. Personal/free email domain
    email_lower = (contact_email or "").lower()
    if any(dom in email_lower or dom in combined for dom in ["@gmail.com", "@yahoo.com", "@hotmail.com", "@outlook.com"]):
        score += 0.20
        flags.append(
            {
                "code": "PERSONAL_EMAIL_DOMAIN",
                "title": "Non-Institutional Contact Email",
                "weight": 0.20,
                "explanation": "Uses a free consumer email domain rather than an institutional healthcare domain.",
            }
        )

    # 5. Missing licensing clarity or unusually extreme salary claim
    if not required_license.strip() or required_license.strip().lower() in {"none", "n/a", "not needed"}:
        score += 0.15
        flags.append(
            {
                "code": "INCONSISTENT_JURISDICTION",
                "title": "Missing Mandatory Licensing Specification",
                "weight": 0.15,
                "explanation": "Vacancy does not clearly specify target healthcare regulatory licensing.",
            }
        )

    score = round(min(1.0, score), 2)
    if score >= 0.55:
        level = "high"
    elif score >= 0.25:
        level = "medium"
    else:
        level = "low"

    return {
        "fraud_risk_score": score,
        "fraud_risk_level": level,
        "flags": flags,
        "disclaimer": (
            "Automated risk signals identify suspicious listing patterns requiring human admin review. "
            "A risk signal does NOT constitute confirmed fraud."
        ),
    }
