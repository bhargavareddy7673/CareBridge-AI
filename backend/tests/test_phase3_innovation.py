def _login(client, email: str, password: str) -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return res.json()["access_token"]


def test_knowledge_graph_provenance_and_dag_traversal(client):
    graph = client.get("/api/v1/innovation/knowledge-graph").json()
    assert graph["is_dag"] is True
    assert graph["node_count"] >= 20
    assert graph["edge_count"] >= 15
    assert graph["unknown_count"] >= 1  # SHA standalone fee schedule marked unknown_awaiting_review

    for node in graph["nodes"]:
        assert node["source_url"].startswith("https://")
        assert node["review_date"] in {"2026-12-08", "2026-12-10"}
        assert node["authority_code"]

    # Prerequisite discovery for UK OSCE must include UK_RN_DEGREE -> UK_NMC_ACCOUNT_EVAL -> UK_CBT_EXAM -> UK_OSCE_EXAM
    prereqs = client.get("/api/v1/innovation/knowledge-graph/prerequisites/UK_OSCE_EXAM").json()
    assert prereqs["found"] is True
    codes = [s["code"] for s in prereqs["ordered_steps"]]
    assert codes.index("UK_RN_DEGREE") < codes.index("UK_NMC_ACCOUNT_EVAL") < codes.index("UK_CBT_EXAM") < codes.index("UK_OSCE_EXAM")


def test_pathway_optimizer_alternatives_and_infeasible_budget(client):
    token = _login(client, "ananya.sharma@demo.carebridge.ai", "DemoNurse2026!")
    headers = {"Authorization": f"Bearer {token}"}

    # UK pathway optimization with realistic $2500 budget & 30 weeks
    uk_res = client.post(
        "/api/v1/innovation/pathway-optimizer",
        headers=headers,
        json={"target_country_code": "UK", "budget_usd": 2500, "available_weeks": 30},
    )
    assert uk_res.status_code == 200
    uk = uk_res.json()
    assert uk["feasible_any"] is True
    assert len(uk["pathways"]) == 2  # IELTS branch vs OET branch
    # IELTS route is cheaper ($260 vs $390)
    assert "IELTS" in uk["recommended_lowest_cost"]

    # Infeasible tight budget ($200) must explicitly report infeasibility & shortfall
    tight_res = client.post(
        "/api/v1/innovation/pathway-optimizer",
        headers=headers,
        json={"target_country_code": "UK", "budget_usd": 200, "available_weeks": 30},
    )
    assert tight_res.status_code == 200
    tight = tight_res.json()
    assert tight["feasible_any"] is False
    assert tight["infeasibility_reason"] is not None
    assert tight["pathways"][0]["budget_shortfall_usd"] > 0

    # Germany pathway preserves unknown state fees without fabricating numeric costs
    de_res = client.post(
        "/api/v1/innovation/pathway-optimizer",
        headers=headers,
        json={"target_country_code": "DE"},
    )
    assert de_res.status_code == 200
    de = de_res.json()
    assert de["pathways"][0]["has_unknown_costs"] is True
    assert len(de["pathways"][0]["unknown_cost_steps"]) >= 1


def test_digital_twin_simulation_isolates_baseline_and_saves_scenarios(client):
    token = _login(client, "ananya.sharma@demo.carebridge.ai", "DemoNurse2026!")
    headers = {"Authorization": f"Bearer {token}"}

    baseline_before = client.get("/api/v1/profiles/me", headers=headers).json()
    assert baseline_before["registration_status"].get("NMC") is False

    # Simulate passing IELTS 7.0, CBT, OSCE, and obtaining NMC PIN
    sim_res = client.post(
        "/api/v1/innovation/digital-twin/simulate",
        headers=headers,
        json={
            "target_country_code": "UK",
            "target_jurisdiction_code": "UK-NMC",
            "language_override": {"IELTS_overall": 7.0, "IELTS_writing": 6.5},
            "pass_exams": ["UK_CBT", "UK_OSCE"],
            "obtain_registrations": ["NMC", "NMC_eval"],
            "budget_usd": 3000,
            "available_weeks": 30,
        },
    )
    assert sim_res.status_code == 200
    sim = sim_res.json()
    assert sim["is_simulation"] is True
    assert sim["before"]["eligibility"]["eligibility_status"] != "ELIGIBLE"
    assert sim["after"]["eligibility"]["eligibility_status"] == "ELIGIBLE"
    assert sim["delta"]["eligible_jobs_delta"] >= 1
    assert sim["delta"]["pathway_cost_delta_usd"] < 0

    # Verify baseline DB profile was NOT mutated by simulation!
    baseline_after = client.get("/api/v1/profiles/me", headers=headers).json()
    assert baseline_after["registration_status"].get("NMC") is False
    assert baseline_after["language_proficiency"]["IELTS_overall"] == 6.5

    # Save and list scenario
    save_res = client.post(
        "/api/v1/innovation/digital-twin/scenarios",
        headers=headers,
        json={
            "name": "UK Fast-Track Full NMC",
            "mutations": {
                "target_country_code": "UK",
                "language_override": {"IELTS_overall": 7.0, "IELTS_writing": 6.5},
                "pass_exams": ["UK_CBT", "UK_OSCE"],
                "obtain_registrations": ["NMC", "NMC_eval"],
            },
        },
    )
    assert save_res.status_code == 201
    scenarios = client.get("/api/v1/innovation/digital-twin/scenarios", headers=headers).json()
    assert any(s["name"] == "UK Fast-Track Full NMC" for s in scenarios)

    # Reset works cleanly
    reset_res = client.post("/api/v1/innovation/digital-twin/reset", headers=headers)
    assert reset_res.status_code == 200
