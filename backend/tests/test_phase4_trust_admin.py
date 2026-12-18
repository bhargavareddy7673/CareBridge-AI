def _login(client, email: str, password: str) -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return res.json()["access_token"]


def test_who_safeguards_ethical_policy_non_discriminatory(client):
    # Default active 2026 list contains 36 countries (Nigeria active; Ghana exited 2026 vs 2023)
    ng_2026 = client.get("/api/v1/trust/ethics/overview?source_country_iso=NG").json()
    assert ng_2026["safeguard_list_count"] == 36
    assert ng_2026["safeguard_list_2026_count"] == 36
    assert ng_2026["safeguard_list_2023_count"] == 55
    assert len(ng_2026["removed_in_2026"]) == 19
    assert ng_2026["active_recruitment_warning"] is True
    assert len(ng_2026["warnings"]) == 1
    assert "retain the right" in ng_2026["warnings"][0]["individual_rights_note"]

    # Ghana exited the 2026 Safeguards List, but still shows non-discrimination guidance under historical 2023 view
    gh_2026 = client.get("/api/v1/trust/ethics/overview?source_country_iso=GH").json()
    assert gh_2026["active_recruitment_warning"] is False
    assert gh_2026["exited_2026_notice"] is not None

    gh_2023 = client.get("/api/v1/trust/ethics/overview?source_country_iso=GH&list_version=2023").json()
    assert gh_2023["safeguard_list_count"] == 55
    assert gh_2023["active_recruitment_warning"] is True
    assert "retain the right" in gh_2023["warnings"][0]["individual_rights_note"]

    # India is not on either list
    in_res = client.get("/api/v1/trust/ethics/overview?source_country_iso=IN").json()
    assert in_res["active_recruitment_warning"] is False


def test_credential_upload_sha256_integrity_and_human_review(client):
    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "email": "cred_test_nurse@example.com",
            "password": "TestPassword2026!",
            "full_name": "Cred Test Nurse",
            "role": "candidate",
        },
    )
    assert reg_res.status_code in (200, 201)
    cand_token = _login(client, "cred_test_nurse@example.com", "TestPassword2026!")
    from app.main import app as fastapi_app
    from app.core.database import get_db
    from app.core.security import hash_password
    from app.models.user import Role, User
    db_gen = fastapi_app.dependency_overrides[get_db]()
    s = next(db_gen)
    try:
        admin_role = s.query(Role).filter(Role.name == "admin").first()
        u = s.query(User).filter(User.email == "test_admin_review@example.com").first()
        if not u:
            s.add(User(email="test_admin_review@example.com", password_hash=hash_password("TestAdminPass2026!"), full_name="Test Admin", role_id=admin_role.id, is_active=True, is_demo=False))
            s.commit()
    finally:
        try:
            next(db_gen)
        except StopIteration:
            pass
    admin_token = _login(client, "test_admin_review@example.com", "TestAdminPass2026!")

    pdf_payload = b"%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF"
    up_res = client.post(
        "/api/v1/trust/credentials/upload",
        headers={"Authorization": f"Bearer {cand_token}"},
        data={"title": "Karnataka Nursing Registration Certificate", "credential_type": "License"},
        files={"file": ("license.pdf", pdf_payload, "application/pdf")},
    )
    assert up_res.status_code == 201
    cred = up_res.json()
    assert cred["status"] == "Submitted"
    assert len(cred["sha256_hash"]) == 64
    assert "does NOT prove official credential authenticity" in cred["integrity_disclaimer"]

    # Integrity verification succeeds
    integ = client.get(
        f"/api/v1/trust/credentials/{cred['id']}/integrity",
        headers={"Authorization": f"Bearer {cand_token}"},
    )
    assert integ.status_code == 200
    assert integ.json()["integrity_intact"] is True

    # Candidate cannot call admin review endpoint
    forbidden = client.post(
        f"/api/v1/admin/credentials/{cred['id']}/review",
        headers={"Authorization": f"Bearer {cand_token}"},
        json={"new_status": "Reviewed", "comment": "Self review attempt"},
    )
    assert forbidden.status_code == 403

    # External verification requires an explicit reference
    missing_ref = client.post(
        f"/api/v1/admin/credentials/{cred['id']}/review",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"new_status": "Externally verified", "comment": "Missing ref"},
    )
    assert missing_ref.status_code == 400

    # Admin completes auditable review
    rev = client.post(
        f"/api/v1/admin/credentials/{cred['id']}/review",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "new_status": "Reviewed",
            "comment": "Document clear and SHA-256 verified; queued for primary-source check.",
        },
    )
    assert rev.status_code == 200
    assert rev.json()["new_status"] == "Reviewed"


def test_career_assistant_citations_and_abstention(client):
    token = _login(client, "ananya.sharma@demo.carebridge.ai", "DemoNurse2026!")
    headers = {"Authorization": f"Bearer {token}"}

    # Grounded regulatory question
    ok_res = client.post(
        "/api/v1/trust/assistant/ask",
        headers=headers,
        json={"question": "What are the NMC UK fees and English IELTS requirements for overseas nurses?"},
    )
    assert ok_res.status_code == 200
    body = ok_res.json()
    assert body["grounded"] is True
    assert body["abstained"] is False
    assert len(body["citations"]) >= 1
    assert any("nmc.org.uk" in c["source_url"] for c in body["citations"])

    # Unverifiable / out-of-scope question must abstain
    abs_res = client.post(
        "/api/v1/trust/assistant/ask",
        headers=headers,
        json={"question": "Can you guarantee my Canada NCLEX salary prediction?"},
    )
    assert abs_res.status_code == 200
    abs_body = abs_res.json()
    assert abs_body["abstained"] is True
    assert abs_body["citations"] == []


def test_employer_workforce_simulator_and_admin_overview(client):
    emp_token = _login(client, "recruiter@nhs-royaldemo.uk.example", "DemoEmployer2026!")
    from app.main import app as fastapi_app
    from app.core.database import get_db
    from app.core.security import hash_password
    from app.models.user import Role, User
    db_gen = fastapi_app.dependency_overrides[get_db]()
    s = next(db_gen)
    try:
        admin_role = s.query(Role).filter(Role.name == "admin").first()
        u = s.query(User).filter(User.email == "test_admin_review@example.com").first()
        if not u:
            s.add(User(email="test_admin_review@example.com", password_hash=hash_password("TestAdminPass2026!"), full_name="Test Admin", role_id=admin_role.id, is_active=True, is_demo=False))
            s.commit()
    finally:
        try:
            next(db_gen)
        except StopIteration:
            pass
    admin_token = _login(client, "test_admin_review@example.com", "TestAdminPass2026!")

    sim_res = client.post(
        "/api/v1/trust/workforce-simulator",
        headers={"Authorization": f"Bearer {emp_token}"},
        json={
            "target_country_code": "UK",
            "assume_language_training": True,
            "assume_exam_prep_sponsorship": True,
            "use_synthetic_pool": True,
        },
    )
    assert sim_res.status_code == 200
    sim = sim_res.json()
    assert sim["is_illustrative_simulation"] is True
    assert sim["pool_size"] >= 2
    assert sim["post_intervention_eligible"] >= sim["baseline_breakdown"]["eligible_now"]

    admin_ov = client.get("/api/v1/admin/overview", headers={"Authorization": f"Bearer {admin_token}"})
    assert admin_ov.status_code == 200
    assert admin_ov.json()["jobs_flagged"] >= 1
    assert admin_ov.json()["regulatory_nodes_total"] >= 20
