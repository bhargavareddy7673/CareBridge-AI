import json
from typing import Any, Dict, List, Optional, Tuple

import networkx as nx
from sqlalchemy.orm import Session

from app.models import RegulatoryAuthority, RegulatoryRequirement


def build_regulatory_graph(
    db: Session,
    country_code: Optional[str] = None,
    jurisdiction_code: Optional[str] = None,
) -> Tuple[nx.DiGraph, Dict[str, Any]]:
    """
    Construct a directed NetworkX knowledge graph from persisted regulatory requirements.
    Every requirement node preserves authoritative source URL, review date, status, and uncertainty notes.
    """
    reqs = db.query(RegulatoryRequirement).all()
    G = nx.DiGraph()

    filtered: List[RegulatoryRequirement] = []
    for r in reqs:
        auth = r.authority
        jur = auth.jurisdiction if auth else None
        ctry = jur.country if jur else None
        c_iso = ctry.iso_code if ctry else ""
        j_code = jur.code if jur else ""

        if country_code and c_iso != country_code.upper():
            continue
        if jurisdiction_code and j_code != jurisdiction_code.upper():
            continue
        filtered.append(r)

    for r in filtered:
        auth = r.authority
        jur = auth.jurisdiction if auth else None
        ctry = jur.country if jur else None
        prereqs = json.loads(r.prerequisite_codes_json or "[]")
        G.add_node(
            r.code,
            node_type="requirement",
            code=r.code,
            title=r.title,
            description=r.description,
            category=r.category,
            profession=r.profession,
            country_code=ctry.iso_code if ctry else "",
            country_name=ctry.name if ctry else "",
            jurisdiction_code=jur.code if jur else "",
            jurisdiction_name=jur.name if jur else "",
            authority_code=auth.code if auth else "",
            authority_name=auth.name if auth else "",
            official_url=auth.official_url if auth else r.source_url,
            source_url=r.source_url,
            review_date=r.review_date,
            status=r.status,
            is_mandatory=r.is_mandatory,
            alternative_group=r.alternative_group,
            official_fee_display=r.official_fee_display,
            estimated_cost_usd=r.estimated_cost_usd,
            estimated_weeks=r.estimated_weeks,
            uncertainty_notes=r.uncertainty_notes,
            raw_prereqs=prereqs,
        )

    for r in filtered:
        prereqs = json.loads(r.prerequisite_codes_json or "[]")
        for p_expr in prereqs:
            # Handle OR prerequisites like "UK_ENGLISH_IELTS|UK_ENGLISH_OET"
            parts = [p.strip() for p in p_expr.split("|") if p.strip()]
            is_or = len(parts) > 1
            for p_code in parts:
                if p_code in G.nodes:
                    G.add_edge(
                        p_code,
                        r.code,
                        relation="alternative_prerequisite" if is_or else "mandatory_prerequisite",
                        or_group=p_expr if is_or else None,
                    )

    # Compute deterministic layered layout coordinates for UI graph visualization
    layers: Dict[str, int] = {}
    if G.number_of_nodes() > 0:
        for gen_idx, gen_nodes in enumerate(nx.topological_generations(G)):
            for node_id in sorted(gen_nodes):
                layers[node_id] = gen_idx

    layer_buckets: Dict[int, List[str]] = {}
    for nid, l_idx in layers.items():
        layer_buckets.setdefault(l_idx, []).append(nid)

    nodes_payload: List[Dict[str, Any]] = []
    for nid, data in G.nodes(data=True):
        l_idx = layers.get(nid, 0)
        bucket = layer_buckets.get(l_idx, [nid])
        row_idx = bucket.index(nid)
        nodes_payload.append(
            {
                **data,
                "layer": l_idx,
                "x": 90 + l_idx * 240,
                "y": 75 + row_idx * 135,
            }
        )

    edges_payload = [
        {
            "source": u,
            "target": v,
            "relation": edata.get("relation", "mandatory_prerequisite"),
            "or_group": edata.get("or_group"),
        }
        for u, v, edata in G.edges(data=True)
    ]

    meta = {
        "node_count": G.number_of_nodes(),
        "edge_count": G.number_of_edges(),
        "is_dag": nx.is_directed_acyclic_graph(G),
        "verified_count": sum(1 for _, d in G.nodes(data=True) if d["status"] == "verified"),
        "conditional_count": sum(1 for _, d in G.nodes(data=True) if d["status"] == "conditional"),
        "unknown_count": sum(1 for _, d in G.nodes(data=True) if d["status"] == "unknown_awaiting_review"),
        "nodes": nodes_payload,
        "edges": edges_payload,
    }
    return G, meta


def discover_prerequisites(db: Session, requirement_code: str) -> Dict[str, Any]:
    """Traverse the NetworkX regulatory graph to discover all prerequisite dependencies."""
    G, _ = build_regulatory_graph(db)
    if requirement_code not in G.nodes:
        return {"requirement_code": requirement_code, "found": False, "prerequisites": []}

    ancestors = nx.ancestors(G, requirement_code)
    sub = G.subgraph(ancestors | {requirement_code})
    ordered = list(nx.topological_sort(sub))
    return {
        "requirement_code": requirement_code,
        "found": True,
        "ordered_steps": [dict(G.nodes[n]) for n in ordered],
    }
