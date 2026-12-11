import json
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.audit import record_audit_log
from app.core.database import get_db
from app.core.security import get_current_user, require_role
from app.models import CareerDigitalTwin, CareerScenario, Job, ProfessionalProfile, User
from app.schemas.innovation import (
    PathwayOptimizeRequest,
    SaveScenarioRequest,
    TwinSimulationMutations,
)
from app.services.digital_twin import run_digital_twin_simulation, save_digital_twin_scenario
from app.services.eligibility_engine import evaluate_jurisdiction_eligibility
from app.services.knowledge_graph import build_regulatory_graph, discover_prerequisites
from app.services.pathway_optimizer import optimize_career_pathways
from app.services.profile_serializer import job_to_dict, profile_to_state

router = APIRouter(prefix="/innovation", tags=["Digital Twin, Knowledge Graph & Optimizer"])


@router.get("/knowledge-graph")
def get_knowledge_graph(
    country_code: Optional[str] = None,
    jurisdiction_code: Optional[str] = None,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    _, meta = build_regulatory_graph(db, country_code=country_code, jurisdiction_code=jurisdiction_code)
    return meta


@router.get("/knowledge-graph/prerequisites/{requirement_code}")
def get_requirement_prerequisites(requirement_code: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    res = discover_prerequisites(db, requirement_code)
    if not res["found"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Regulatory requirement node not found.")
    return res


@router.post("/pathway-optimizer")
def optimize_pathway(
    payload: PathwayOptimizeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    completed = payload.completed_codes
    budget = payload.budget_usd
    weeks = payload.available_weeks

    if current_user.role and current_user.role.name == "candidate" and current_user.profile:
        prof_name = (current_user.profile.profession or "").strip() or "Unknown / Pending Confirmation"
        if prof_name != "Registered Nurse":
            return {
                "assessment_supported": False,
                "profession": prof_name,
                "jurisdiction_code": payload.target_jurisdiction_code or "",
                "target_milestone": "",
                "feasible_any": False,
                "infeasibility_reason": (
                    "Our personalised healthcare career planning currently supports Registered Nurses. "
                    "You can still explore available job opportunities."
                ),
                "recommended_lowest_cost": "",
                "recommended_shortest_time": "",
                "recommended_balanced": "",
                "pathways": [],
                "transparency_note": "No nursing career roadmap was generated because your current profile profession is outside Registered Nursing.",
            }
        state = profile_to_state(current_user.profile)
        if completed is None:
            elig = evaluate_jurisdiction_eligibility(
                state, payload.target_country_code, payload.target_jurisdiction_code
            )
            completed = elig["completed_codes"]
        if budget is None:
            budget = state["budget_usd"]
        if weeks is None:
            weeks = state["available_weeks"]

    return optimize_career_pathways(
        db=db,
        target_country_code=payload.target_country_code,
        target_jurisdiction_code=payload.target_jurisdiction_code,
        completed_codes=completed or [],
        budget_usd=budget,
        available_weeks=weeks,
    )


@router.get("/digital-twin/baseline")
def get_digital_twin_baseline(
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate profile not found.")
    state = profile_to_state(profile)
    if (profile.profession or "").strip() != "Registered Nurse":
        return {
            "assessment_supported": False,
            "profession": profile.profession,
            "scope_message": (
                "Our personalised healthcare career planning currently supports Registered Nurses. "
                "You can still explore available job opportunities."
            ),
            "profile": state,
            "eligibility_matrix": [],
        }
    jurisdictions = [
        ("UK", "UK-NMC"),
        ("DE", "DE-FED"),
        ("AE", "AE-DHA"),
        ("AE", "AE-DOH"),
        ("AE", "AE-MOHAP"),
        ("AE", "AE-SHA"),
    ]
    eligibility_matrix = [evaluate_jurisdiction_eligibility(state, c, j) for c, j in jurisdictions]
    return {
        "assessment_supported": True,
        "profession": profile.profession,
        "scope_message": None,
        "profile": state,
        "eligibility_matrix": eligibility_matrix,
    }


@router.post("/digital-twin/simulate")
def simulate_digital_twin(
    mutations: TwinSimulationMutations,
    request: Request,
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate profile not found.")
    if profile.profession != "Registered Nurse":
        return {
            "assessment_supported": False,
            "is_simulation": False,
            "profession": profile.profession,
            "scope_message": (
                "Career simulation currently models Registered Nurse licensing pathways only. "
                "No nursing simulation was generated for your current profile."
            ),
        }

    result = run_digital_twin_simulation(db, profile, mutations)
    record_audit_log(
        db,
        action="DIGITAL_TWIN_SIMULATED",
        resource_type="career_digital_twin",
        resource_id=str(profile.id),
        user_id=current_user.id,
        details={"target": result["target_jurisdiction_code"], "delta": result["delta"]},
        ip_address=request.client.host if request.client else "local",
    )
    return result


@router.post("/digital-twin/scenarios", status_code=status.HTTP_201_CREATED)
def save_scenario(
    payload: SaveScenarioRequest,
    request: Request,
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate profile not found.")
    if profile.profession != "Registered Nurse":
        return {
            "assessment_supported": False,
            "is_simulation": False,
            "profession": profile.profession,
            "scope_message": (
                "Career simulation currently models Registered Nurse licensing pathways only. "
                "No nursing simulation was generated for your current profile."
            ),
        }
    saved = save_digital_twin_scenario(db, profile, payload.name, payload.mutations)
    record_audit_log(
        db,
        action="DIGITAL_TWIN_SCENARIO_SAVED",
        resource_type="career_scenario",
        resource_id=str(saved["id"]),
        user_id=current_user.id,
        details={"name": saved["name"]},
        ip_address=request.client.host if request.client else "local",
    )
    return saved


@router.get("/digital-twin/scenarios")
def list_saved_scenarios(
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile or not profile.digital_twin:
        return []
    scenarios = (
        db.query(CareerScenario)
        .filter(CareerScenario.twin_id == profile.digital_twin.id)
        .order_by(CareerScenario.created_at.desc())
        .all()
    )
    return [
        {
            "id": s.id,
            "name": s.name,
            "target_country_code": s.target_country_code,
            "target_jurisdiction_code": s.target_jurisdiction_code,
            "mutations": json.loads(s.mutations_json),
            "delta": json.loads(s.pathway_summary_json),
            "created_at": s.created_at.isoformat(),
        }
        for s in scenarios
    ]


@router.delete("/digital-twin/scenarios/{scenario_id}")
def delete_saved_scenario(
    scenario_id: int,
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
):
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile or not profile.digital_twin:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scenario not found.")
    scenario = db.query(CareerScenario).filter(
        CareerScenario.id == scenario_id, CareerScenario.twin_id == profile.digital_twin.id
    ).first()
    if not scenario:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scenario not found.")
    db.delete(scenario)
    db.commit()
    return {"status": "deleted"}


@router.post("/digital-twin/reset")
def reset_digital_twin(
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found.")
    twin = db.query(CareerDigitalTwin).filter(CareerDigitalTwin.profile_id == profile.id).first()
    if twin:
        twin.active_state_json = json.dumps({"baseline": True})
        db.commit()
    return run_digital_twin_simulation(db, profile, TwinSimulationMutations(target_country_code="UK"))


@router.get("/skill-gaps")
def get_skill_and_qualification_gaps(
    target_country_code: str = "UK",
    target_jurisdiction_code: Optional[str] = None,
    current_user: User = Depends(require_role("candidate")),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found.")
    if profile.profession != "Registered Nurse":
        return {
            "assessment_supported": False,
            "profession": profile.profession,
            "target_country_code": target_country_code.upper(),
            "jurisdiction_code": "",
            "regulatory_eligibility": None,
            "candidate_skills": [],
            "matched_in_demand_skills": [],
            "missing_in_demand_skills": [],
            "jobs_analyzed": 0,
            "scope_message": "Our personalised healthcare career planning currently supports Registered Nurses.",
        }
    state = profile_to_state(profile)
    elig = evaluate_jurisdiction_eligibility(state, target_country_code, target_jurisdiction_code)

    # Aggregate clinical skill demand from open vacancies in the target country
    jobs = db.query(Job).filter(Job.status == "open").limit(80).all()
    country_jobs = [job_to_dict(j) for j in jobs if j.country and j.country.iso_code == target_country_code.upper()]
    if not country_jobs:
        country_jobs = [job_to_dict(j) for j in jobs]

    demand_counts: Dict[str, int] = {}
    for j in country_jobs:
        for sk in j["desired_skills"]:
            demand_counts[sk] = demand_counts.get(sk, 0) + 1

    cand_skills_lower = {s.lower() for s in state["skills"]}
    skill_gaps = []
    matched_skills = []
    for sk, cnt in sorted(demand_counts.items(), key=lambda x: x[1], reverse=True):
        item = {"skill": sk, "vacancy_demand_count": cnt}
        if sk.lower() in cand_skills_lower:
            matched_skills.append(item)
        else:
            skill_gaps.append(item)

    return {
        "target_country_code": target_country_code.upper(),
        "jurisdiction_code": elig["jurisdiction_code"],
        "regulatory_eligibility": elig,
        "candidate_skills": state["skills"],
        "matched_in_demand_skills": matched_skills,
        "missing_in_demand_skills": skill_gaps,
        "jobs_analyzed": len(country_jobs),
    }
