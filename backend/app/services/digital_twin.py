import copy
import json
from datetime import datetime, timezone
from typing import Any, Dict, List

from sqlalchemy.orm import Session

from app.models import CareerDigitalTwin, CareerScenario, Job, PathwayStep, ProfessionalProfile
from app.schemas.innovation import TwinSimulationMutations
from app.services.eligibility_engine import evaluate_jurisdiction_eligibility
from app.services.matching_engine import match_candidate_to_jobs
from app.services.pathway_optimizer import optimize_career_pathways
from app.services.profile_serializer import job_to_dict, profile_to_state


def apply_mutations_to_state(baseline: Dict[str, Any], mut: TwinSimulationMutations) -> Dict[str, Any]:
    """
    Create an isolated virtual state by applying what-if simulation deltas
    WITHOUT modifying the candidate's verified profile.
    """
    sim = copy.deepcopy(baseline)
    sim["years_experience"] = round(float(sim.get("years_experience") or 0.0) + mut.add_years_experience, 1)

    if mut.budget_usd is not None:
        sim["budget_usd"] = float(mut.budget_usd)
    if mut.available_weeks is not None:
        sim["available_weeks"] = int(mut.available_weeks)

    sim["preferred_countries"] = [mut.target_country_code]

    if mut.add_specialization:
        sim["specialization"] = mut.add_specialization

    existing_skills = list(sim.get("skills", []))
    for sk in mut.add_skills:
        if sk and sk not in existing_skills:
            existing_skills.append(sk)
    sim["skills"] = existing_skills

    lang = dict(sim.get("language_proficiency", {}))
    if mut.language_override:
        lang.update(mut.language_override)
    sim["language_proficiency"] = lang

    exams = dict(sim.get("exam_status", {}))
    for ex in mut.pass_exams:
        exams[ex] = True
    sim["exam_status"] = exams

    regs = dict(sim.get("registration_status", {}))
    for reg in mut.obtain_registrations:
        regs[reg] = True
    sim["registration_status"] = regs

    return sim


def _evaluate_snapshot(
    db: Session,
    state: Dict[str, Any],
    country_code: str,
    jurisdiction_code: str | None,
    jobs_dicts: List[Dict[str, Any]],
) -> Dict[str, Any]:
    elig = evaluate_jurisdiction_eligibility(state, country_code, jurisdiction_code)
    pathways = optimize_career_pathways(
        db=db,
        target_country_code=country_code,
        target_jurisdiction_code=jurisdiction_code,
        completed_codes=elig["completed_codes"],
        budget_usd=state.get("budget_usd"),
        available_weeks=state.get("available_weeks"),
    )
    target_jobs = [j for j in jobs_dicts if j["country_iso"] == country_code and j["status"] == "open"]
    if not target_jobs:
        target_jobs = [j for j in jobs_dicts if j["status"] == "open"]
    matches, _ = match_candidate_to_jobs(state, target_jobs[:20], include_tfidf=False)

    eligible_job_count = sum(1 for m in matches if m["eligibility_status"] == "ELIGIBLE")
    pending_job_count = sum(1 for m in matches if m["eligibility_status"] == "PARTIALLY_ELIGIBLE_PENDING")

    best_path = pathways["pathways"][0] if pathways["pathways"] else None
    return {
        "state": {
            "years_experience": state["years_experience"],
            "specialization": state["specialization"],
            "budget_usd": state["budget_usd"],
            "available_weeks": state["available_weeks"],
            "skills": state["skills"],
            "language_proficiency": state["language_proficiency"],
            "exam_status": state["exam_status"],
            "registration_status": state["registration_status"],
        },
        "eligibility": elig,
        "pathway_summary": {
            "jurisdiction_code": pathways["jurisdiction_code"],
            "feasible_any": pathways["feasible_any"],
            "infeasibility_reason": pathways["infeasibility_reason"],
            "recommended_lowest_cost": pathways.get("recommended_lowest_cost"),
            "recommended_shortest_time": pathways.get("recommended_shortest_time"),
            "recommended_balanced": pathways.get("recommended_balanced"),
            "best_known_cost_usd": best_path["known_estimated_cost_usd"] if best_path else None,
            "best_known_weeks": best_path["known_estimated_weeks"] if best_path else None,
            "pending_steps_count": best_path["pending_steps_count"] if best_path else None,
            "pathways": pathways["pathways"],
        },
        "job_summary": {
            "total_evaluated": len(matches),
            "eligible_count": eligible_job_count,
            "pending_count": pending_job_count,
            "top_matches": matches[:5],
        },
    }


def run_digital_twin_simulation(
    db: Session,
    profile: ProfessionalProfile,
    mutations: TwinSimulationMutations,
) -> Dict[str, Any]:
    """
    Execute a full before-and-after Career Digital Twin simulation:
    - Evaluates verified baseline profile vs. simulated hypothetical profile.
    - Recomputes statutory eligibility, optimal regulatory pathways, and semantic job matches.
    """
    baseline_state = profile_to_state(profile)
    simulated_state = apply_mutations_to_state(baseline_state, mutations)

    jobs = db.query(Job).filter(Job.status == "open").limit(60).all()
    jobs_dicts = [job_to_dict(j) for j in jobs]

    before = _evaluate_snapshot(
        db,
        baseline_state,
        mutations.target_country_code,
        mutations.target_jurisdiction_code,
        jobs_dicts,
    )
    after = _evaluate_snapshot(
        db,
        simulated_state,
        mutations.target_country_code,
        mutations.target_jurisdiction_code,
        jobs_dicts,
    )

    before_met = {m["code"] for m in before["eligibility"]["met_requirements"]}
    after_met = {m["code"] for m in after["eligibility"]["met_requirements"]}
    newly_satisfied = sorted(after_met - before_met)

    before_cost = before["pathway_summary"]["best_known_cost_usd"] or 0.0
    after_cost = after["pathway_summary"]["best_known_cost_usd"] or 0.0
    before_wks = before["pathway_summary"]["best_known_weeks"] or 0
    after_wks = after["pathway_summary"]["best_known_weeks"] or 0

    delta = {
        "eligibility_before": before["eligibility"]["eligibility_status"],
        "eligibility_after": after["eligibility"]["eligibility_status"],
        "newly_satisfied_codes": newly_satisfied,
        "remaining_gaps_count": len(after["eligibility"]["missing_requirements"]),
        "eligible_jobs_delta": after["job_summary"]["eligible_count"] - before["job_summary"]["eligible_count"],
        "pathway_cost_delta_usd": round(after_cost - before_cost, 2),
        "pathway_weeks_delta": int(after_wks - before_wks),
        "feasibility_before": before["pathway_summary"]["feasible_any"],
        "feasibility_after": after["pathway_summary"]["feasible_any"],
    }

    # Update twin last_simulated_at metadata (without touching baseline profile!)
    twin = db.query(CareerDigitalTwin).filter(CareerDigitalTwin.profile_id == profile.id).first()
    if twin:
        twin.active_state_json = json.dumps(mutations.model_dump())
        twin.last_simulated_at = datetime.now(timezone.utc)
        db.commit()

    return {
        "is_simulation": True,
        "separation_notice": "Simulated scenario results are isolated from your verified profile.",
        "target_country_code": mutations.target_country_code,
        "target_jurisdiction_code": after["eligibility"]["jurisdiction_code"],
        "mutations": mutations.model_dump(),
        "before": before,
        "after": after,
        "delta": delta,
    }


def save_digital_twin_scenario(
    db: Session,
    profile: ProfessionalProfile,
    name: str,
    mutations: TwinSimulationMutations,
) -> Dict[str, Any]:
    sim_result = run_digital_twin_simulation(db, profile, mutations)
    twin = db.query(CareerDigitalTwin).filter(CareerDigitalTwin.profile_id == profile.id).first()
    if not twin:
        twin = CareerDigitalTwin(profile_id=profile.id, active_state_json="{}")
        db.add(twin)
        db.flush()

    scenario = CareerScenario(
        twin_id=twin.id,
        name=name.strip(),
        target_country_code=mutations.target_country_code,
        target_jurisdiction_code=sim_result["target_jurisdiction_code"],
        mutations_json=json.dumps(mutations.model_dump()),
        baseline_snapshot_json=json.dumps(sim_result["before"]),
        simulated_snapshot_json=json.dumps(sim_result["after"]),
        pathway_summary_json=json.dumps(sim_result["delta"]),
    )
    db.add(scenario)
    db.flush()

    pathways = sim_result["after"]["pathway_summary"]["pathways"]
    if pathways:
        for step in pathways[0]["steps"]:
            db.add(
                PathwayStep(
                    scenario_id=scenario.id,
                    step_order=step["step_order"],
                    requirement_code=step["code"],
                    title=step["title"],
                    status=step["status"],
                    estimated_cost_usd=step["estimated_cost_usd"],
                    estimated_weeks=step["estimated_weeks"],
                    is_optional=False,
                )
            )
    db.commit()
    db.refresh(scenario)
    return {
        "id": scenario.id,
        "name": scenario.name,
        "target_country_code": scenario.target_country_code,
        "target_jurisdiction_code": scenario.target_jurisdiction_code,
        "mutations": json.loads(scenario.mutations_json),
        "delta": json.loads(scenario.pathway_summary_json),
        "created_at": scenario.created_at.isoformat(),
    }
