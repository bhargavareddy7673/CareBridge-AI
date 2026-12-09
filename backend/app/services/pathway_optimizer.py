from itertools import product
from typing import Any, Dict, List, Optional, Tuple

import networkx as nx
from sqlalchemy.orm import Session

from app.services.knowledge_graph import build_regulatory_graph


TARGET_MILESTONE_BY_JURISDICTION = {
    "UK-NMC": "UK_NMC_PIN_FINAL",
    "DE-FED": "DE_FULL_RECOGNITION",
    "AE-DHA": "UAE_DHA_ELIGIBILITY",
    "AE-DOH": "UAE_DOH_LICENSE",
    "AE-MOHAP": "UAE_MOHAP_LICENSE",
    "AE-SHA": "UAE_SHA_LICENSE",
}


def _resolve_target_jurisdiction(country_code: str, jurisdiction_code: Optional[str]) -> str:
    c = country_code.upper()
    if jurisdiction_code and jurisdiction_code.upper() in TARGET_MILESTONE_BY_JURISDICTION:
        return jurisdiction_code.upper()
    return {"UK": "UK-NMC", "DE": "DE-FED", "AE": "AE-DHA"}.get(c, "UK-NMC")


def _expand_route_variants(G: nx.DiGraph, target_node: str) -> List[Tuple[str, List[str]]]:
    """
    Expand prerequisite closure into explicit concrete route variants whenever OR-alternatives exist
    (e.g., UK IELTS vs OET; Germany Kenntnisprüfung vs Anpassungslehrgang).
    """
    ancestors = nx.ancestors(G, target_node) | {target_node}
    sub = G.subgraph(ancestors)

    # Identify OR-alternative groups present in the subgraph
    alt_groups: Dict[str, List[str]] = {}
    for nid, data in sub.nodes(data=True):
        grp = data.get("alternative_group")
        if grp:
            alt_groups.setdefault(grp, []).append(nid)

    if not alt_groups:
        return [("Standard Regulatory Pathway", list(nx.topological_sort(sub)))]

    group_names = sorted(alt_groups.keys())
    choice_lists = [sorted(alt_groups[g]) for g in group_names]
    variants: List[Tuple[str, List[str]]] = []

    for combo in product(*choice_lists):
        excluded = set()
        for grp, chosen in zip(group_names, combo):
            for option in alt_groups[grp]:
                if option != chosen:
                    excluded.add(option)
        keep_nodes = [n for n in sub.nodes if n not in excluded]
        route_graph = sub.subgraph(keep_nodes)
        ordered = list(nx.topological_sort(route_graph))
        label_parts = [
            (
                sub.nodes[c]["title"].split("—")[1].strip()
                if "—" in sub.nodes[c]["title"]
                else sub.nodes[c]["title"].strip()
            )
            for c in combo
        ]
        variants.append((f"Via {' + '.join(label_parts)}", ordered))

    return variants


def _dijkstra_variant_score(G: nx.DiGraph, ordered_nodes: List[str], completed_set: set, objective: str) -> float:
    """
    Build a directed stage graph over the topological sequence and compute shortest path weight via Dijkstra.
    Unknown cost/duration nodes incur a controlled uncertainty fallback only for internal Dijkstra ordering,
    while reported totals preserve None/unknown transparently.
    """
    stage_graph = nx.DiGraph()
    stage_graph.add_node("START")
    prev = "START"
    for idx, code in enumerate(ordered_nodes):
        node_data = G.nodes[code]
        is_done = code in completed_set
        if is_done:
            w = 0.0
        elif objective == "cost":
            c = node_data.get("estimated_cost_usd")
            w = float(c) if c is not None else 500.0
        else:
            wk = node_data.get("estimated_weeks")
            w = float(wk) if wk is not None else 12.0
        stage_id = f"STEP_{idx}_{code}"
        stage_graph.add_node(stage_id, code=code)
        stage_graph.add_edge(prev, stage_id, weight=w)
        prev = stage_id
    return float(nx.dijkstra_path_length(stage_graph, "START", prev, weight="weight"))


def optimize_career_pathways(
    db: Session,
    target_country_code: str,
    target_jurisdiction_code: Optional[str] = None,
    completed_codes: Optional[List[str]] = None,
    budget_usd: Optional[float] = None,
    available_weeks: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Graph-based Career Pathway Optimization:
    - Uses NetworkX DAG topological ordering + Dijkstra single-objective scoring (lowest cost, shortest time).
    - Computes Pareto-optimal non-dominated pathways across (cost, duration, unknown_count).
    - Evaluates budget & time feasibility explicitly without fabricating unknown fees/durations.
    """
    jur_code = _resolve_target_jurisdiction(target_country_code, target_jurisdiction_code)
    target_node = TARGET_MILESTONE_BY_JURISDICTION[jur_code]

    G, _ = build_regulatory_graph(db)
    if target_node not in G.nodes:
        return {
            "jurisdiction_code": jur_code,
            "target_milestone": target_node,
            "feasible_any": False,
            "error": "Target milestone missing from regulatory knowledge graph.",
            "pathways": [],
        }

    completed_set = set(completed_codes or [])
    variants = _expand_route_variants(G, target_node)
    evaluated: List[Dict[str, Any]] = []

    for variant_label, ordered_codes in variants:
        steps: List[Dict[str, Any]] = []
        known_cost_total = 0.0
        known_weeks_total = 0
        unknown_cost_steps: List[str] = []
        unknown_time_steps: List[str] = []
        pending_count = 0

        for idx, code in enumerate(ordered_codes, start=1):
            ndata = G.nodes[code]
            done = code in completed_set
            step_cost = 0.0 if done else ndata.get("estimated_cost_usd")
            step_weeks = 0 if done else ndata.get("estimated_weeks")

            if not done:
                pending_count += 1
                if step_cost is None:
                    unknown_cost_steps.append(ndata["title"])
                else:
                    known_cost_total += float(step_cost)
                if step_weeks is None:
                    unknown_time_steps.append(ndata["title"])
                else:
                    known_weeks_total += int(step_weeks)

            steps.append(
                {
                    "step_order": idx,
                    "code": code,
                    "title": ndata["title"],
                    "category": ndata["category"],
                    "status": "completed" if done else ndata["status"],
                    "is_completed": done,
                    "official_fee_display": ndata["official_fee_display"],
                    "estimated_cost_usd": step_cost,
                    "estimated_weeks": step_weeks,
                    "source_url": ndata["source_url"],
                    "review_date": ndata["review_date"],
                    "uncertainty_notes": ndata["uncertainty_notes"],
                }
            )

        has_unknown_cost = len(unknown_cost_steps) > 0
        has_unknown_time = len(unknown_time_steps) > 0

        budget_shortfall = None
        time_shortfall = None
        within_budget = True
        within_time = True

        if budget_usd is not None and known_cost_total > budget_usd:
            within_budget = False
            budget_shortfall = round(known_cost_total - budget_usd, 2)
        if available_weeks is not None and known_weeks_total > available_weeks:
            within_time = False
            time_shortfall = int(known_weeks_total - available_weeks)

        feasible = within_budget and within_time

        dijkstra_cost_score = _dijkstra_variant_score(G, ordered_codes, completed_set, "cost")
        dijkstra_time_score = _dijkstra_variant_score(G, ordered_codes, completed_set, "time")

        evaluated.append(
            {
                "route_name": variant_label,
                "target_milestone": target_node,
                "jurisdiction_code": jur_code,
                "pending_steps_count": pending_count,
                "completed_steps_count": len(ordered_codes) - pending_count,
                "known_estimated_cost_usd": round(known_cost_total, 2),
                "has_unknown_costs": has_unknown_cost,
                "unknown_cost_steps": unknown_cost_steps,
                "known_estimated_weeks": known_weeks_total,
                "has_unknown_durations": has_unknown_time,
                "unknown_time_steps": unknown_time_steps,
                "within_budget": within_budget,
                "budget_shortfall_usd": budget_shortfall,
                "within_time": within_time,
                "time_shortfall_weeks": time_shortfall,
                "feasible": feasible,
                "dijkstra_cost_rank": round(dijkstra_cost_score, 2),
                "dijkstra_time_rank": round(dijkstra_time_score, 2),
                "steps": steps,
            }
        )

    # Compute Pareto-optimal subset over (known_cost, known_weeks, unknown_count)
    for idx, p in enumerate(evaluated):
        p_vec = (
            p["known_estimated_cost_usd"],
            p["known_estimated_weeks"],
            len(p["unknown_cost_steps"]) + len(p["unknown_time_steps"]),
        )
        dominated = False
        for jdx, q in enumerate(evaluated):
            if idx == jdx:
                continue
            q_vec = (
                q["known_estimated_cost_usd"],
                q["known_estimated_weeks"],
                len(q["unknown_cost_steps"]) + len(q["unknown_time_steps"]),
            )
            if all(q_k <= p_k for q_k, p_k in zip(q_vec, p_vec)) and any(q_k < p_k for q_k, p_k in zip(q_vec, p_vec)):
                dominated = True
                break
        p["is_pareto_optimal"] = not dominated

    # Tag specific optimization recommendations cleanly
    lowest_cost = min(evaluated, key=lambda x: (x["dijkstra_cost_rank"], x["known_estimated_weeks"]))
    shortest_time = min(evaluated, key=lambda x: (x["dijkstra_time_rank"], x["known_estimated_cost_usd"]))

    # Balanced normalized score across cost and time
    max_c = max((e["known_estimated_cost_usd"] for e in evaluated), default=1.0) or 1.0
    max_t = max((e["known_estimated_weeks"] for e in evaluated), default=1) or 1
    balanced = min(
        evaluated,
        key=lambda x: 0.5 * (x["known_estimated_cost_usd"] / max_c) + 0.5 * (x["known_estimated_weeks"] / max_t),
    )

    for e in evaluated:
        tags: List[str] = []
        reasons: List[str] = []
        if e is lowest_cost:
            tags.append("Lowest Estimated Cost (Dijkstra)")
            reasons.append(
                f"Minimizes known estimated expenses (${e['known_estimated_cost_usd']:.0f} USD known"
                + (" + state-dependent unknowns)" if e["has_unknown_costs"] else ").")
            )
        if e is shortest_time:
            tags.append("Shortest Preparation Time (Dijkstra)")
            reasons.append(
                f"Minimizes estimated timeline ({e['known_estimated_weeks']} weeks known"
                + (" + variable state processing)." if e["has_unknown_durations"] else ").")
            )
        if e is balanced:
            tags.append("Balanced Pareto Recommendation")
            reasons.append("Balances cost and timeline along the non-dominated Pareto frontier.")
        if budget_usd is not None and e["within_budget"] and e["within_time"]:
            tags.append("Within Budget & Time")
        if not e["feasible"]:
            if not e["within_budget"]:
                reasons.append(f"Exceeds specified budget by ${e['budget_shortfall_usd']:.0f} USD (minimum known statutory/prep fees).")
            if not e["within_time"]:
                reasons.append(f"Exceeds available preparation horizon by {e['time_shortfall_weeks']} week(s).")
        if e["has_unknown_costs"] or e["has_unknown_durations"]:
            reasons.append(
                "Note: Unknown state-dependent or authority fees/durations are preserved as Unknown rather than fabricated."
            )

        e["recommendation_tags"] = tags
        e["explanation"] = " ".join(reasons) if reasons else "Satisfies all prerequisite dependencies in topological order."

    feasible_paths = [e for e in evaluated if e["feasible"]]
    return {
        "jurisdiction_code": jur_code,
        "target_milestone": target_node,
        "budget_usd": budget_usd,
        "available_weeks": available_weeks,
        "feasible_any": len(feasible_paths) > 0,
        "infeasibility_reason": (
            None
            if len(feasible_paths) > 0
            else "No regulatory pathway fits within the specified budget and preparation time constraints."
        ),
        "recommended_lowest_cost": lowest_cost["route_name"],
        "recommended_shortest_time": shortest_time["route_name"],
        "recommended_balanced": balanced["route_name"],
        "pathways": evaluated,
        "transparency_note": (
            "Official regulatory fees (e.g., NMC £167/£83/£794/£182) are strictly separated from estimated prep timelines and "
            "state-dependent estimates. Unknown fees remain explicitly unmarked as numeric estimates."
        ),
    }
