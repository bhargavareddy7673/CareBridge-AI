from typing import Any, Dict, List

from sqlalchemy.orm import Session

from app.models import ProfessionalProfile
from app.schemas.innovation import WorkforceSimulationRequest
from app.services.eligibility_engine import evaluate_jurisdiction_eligibility
from app.services.profile_serializer import profile_to_state


def run_workforce_simulation(db: Session, payload: WorkforceSimulationRequest) -> Dict[str, Any]:
    """
    Employer Workforce Scenario Simulator over real or clearly labeled synthetic demonstration pools.
    Explicitly labeled as illustrative scenario modeling — NOT a validated macro workforce forecast.
    """
    q = db.query(ProfessionalProfile)
    if payload.use_synthetic_pool:
        q = q.filter(ProfessionalProfile.is_synthetic.is_(True))
    if payload.specialty_filter:
        q = q.filter(ProfessionalProfile.specialization.ilike(f"%{payload.specialty_filter}%"))
    profiles = q.limit(payload.max_candidates).all()

    eligible_now = 0
    pending_now = 0
    ineligible_now = 0
    unknown_now = 0

    eligible_after_support = 0
    safeguard_origin_count = 0
    skill_counts: Dict[str, int] = {}
    gap_counts: Dict[str, int] = {}

    for prof in profiles:
        state = profile_to_state(prof)
        if state["nationality_who_safeguard"]:
            safeguard_origin_count += 1
        for sk in state["skills"]:
            skill_counts[sk] = skill_counts.get(sk, 0) + 1

        res_now = evaluate_jurisdiction_eligibility(
            state, payload.target_country_code, payload.target_jurisdiction_code
        )
        st = res_now["eligibility_status"]
        if st == "ELIGIBLE":
            eligible_now += 1
        elif st == "PARTIALLY_ELIGIBLE_PENDING":
            pending_now += 1
        elif st == "UNKNOWN":
            unknown_now += 1
        else:
            ineligible_now += 1

        for m in res_now["missing_requirements"]:
            gap_counts[m["code"]] = gap_counts.get(m["code"], 0) + 1

        # Simulate employer training / language / exam sponsorship uplift
        if payload.assume_language_training or payload.assume_exam_prep_sponsorship:
            sim_state = dict(state)
            lang = dict(state["language_proficiency"])
            exams = dict(state["exam_status"])
            regs = dict(state["registration_status"])

            if payload.assume_language_training:
                if payload.target_country_code == "UK":
                    lang["IELTS_overall"] = max(float(lang.get("IELTS_overall") or 0), 7.0)
                    lang["IELTS_listening"] = max(float(lang.get("IELTS_listening") or 0), 7.0)
                    lang["IELTS_reading"] = max(float(lang.get("IELTS_reading") or 0), 7.0)
                    lang["IELTS_speaking"] = max(float(lang.get("IELTS_speaking") or 0), 7.0)
                    lang["IELTS_writing"] = max(float(lang.get("IELTS_writing") or 0), 6.5)
                elif payload.target_country_code == "DE":
                    lang["German_CEFR"] = "B2"

            if payload.assume_exam_prep_sponsorship:
                if payload.target_country_code == "UK":
                    exams["UK_CBT"] = True
                    exams["UK_OSCE"] = True
                    regs["NMC_eval"] = True
                    regs["NMC"] = True
                elif payload.target_country_code == "DE":
                    exams["DE_KENNTNISPRUEFUNG"] = True
                    regs["DE_EQUIVALENCE"] = True
                    regs["DE_ANERKENNUNG"] = True
                elif payload.target_country_code == "AE":
                    exams["UAE_PROMETRIC"] = True
                    regs["DATAFLOW_PSV"] = True
                    regs["DHA"] = True
                    regs["DOH"] = True
                    regs["MOHAP"] = True

            sim_state["language_proficiency"] = lang
            sim_state["exam_status"] = exams
            sim_state["registration_status"] = regs
            res_after = evaluate_jurisdiction_eligibility(
                sim_state, payload.target_country_code, payload.target_jurisdiction_code
            )
            if res_after["eligibility_status"] == "ELIGIBLE":
                eligible_after_support += 1
        else:
            if st == "ELIGIBLE":
                eligible_after_support += 1

    top_gaps = sorted(
        [{"code": k, "count": v} for k, v in gap_counts.items()],
        key=lambda x: x["count"],
        reverse=True,
    )
    top_skills = sorted(
        [{"skill": k, "count": v} for k, v in skill_counts.items()],
        key=lambda x: x["count"],
        reverse=True,
    )[:8]

    return {
        "is_illustrative_simulation": True,
        "is_synthetic_pool": payload.use_synthetic_pool,
        "disclaimer": (
            "Illustrative scenario simulation over synthetic/demonstration candidate records — "
            "do NOT interpret as a validated national labor-market forecast."
        ),
        "target_country_code": payload.target_country_code,
        "target_jurisdiction_code": payload.target_jurisdiction_code,
        "pool_size": len(profiles),
        "baseline_breakdown": {
            "eligible_now": eligible_now,
            "pending_qualifications": pending_now,
            "ineligible": ineligible_now,
            "unknown": unknown_now,
        },
        "post_intervention_eligible": eligible_after_support,
        "net_uplift_candidates": eligible_after_support - eligible_now,
        "top_regulatory_gaps": top_gaps,
        "top_workforce_skills": top_skills,
        "ethical_recruitment_summary": {
            "who_safeguard_origin_profiles": safeguard_origin_count,
            "guidance": (
                f"{safeguard_origin_count} candidate(s) in this pool originate from WHO 2023 Safeguards List countries. "
                "Bulk targeted hiring campaigns in listed nations require bilateral government frameworks; "
                "individual applications remain protected against nationality-based exclusion."
            ),
        },
    }
