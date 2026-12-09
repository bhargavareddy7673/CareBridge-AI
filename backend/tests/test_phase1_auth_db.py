from app.models import AuditLog, Country, Jurisdiction, RegulatoryRequirement


def test_health_endpoint(client):
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "healthy"
    assert body["zero_cost_local_ai"] is True


def test_reference_seeding_integrity(client, db_session):
    safeguard_countries = db_session.query(Country).filter(Country.who_safeguard_listed.is_(True)).all()
    assert len(safeguard_countries) == 55

    jurisdictions = client.get("/api/v1/reference/jurisdictions").json()
    uae_codes = {j["code"] for j in jurisdictions if j["country_iso"] == "AE"}
    assert uae_codes == {"AE-DHA", "AE-DOH", "AE-MOHAP", "AE-SHA"}

    reqs = db_session.query(RegulatoryRequirement).all()
    assert len(reqs) >= 20
    for r in reqs:
        assert r.source_url.startswith("https://")
        assert r.review_date == "2026-12-08"


def test_register_login_and_delete_privacy_workflow(client, db_session):
    # Register a new candidate
    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "email": "new.nurse@test.example",
            "password": "StrongPassword123!",
            "full_name": "Meera Nair",
            "role": "candidate",
            "country_iso": "IN",
        },
    )
    assert reg_res.status_code == 201
    token = reg_res.json()["access_token"]
    assert reg_res.json()["user"]["role"] == "candidate"

    # Duplicate email rejected
    dup_res = client.post(
        "/api/v1/auth/register",
        json={
            "email": "new.nurse@test.example",
            "password": "StrongPassword123!",
            "full_name": "Meera Nair",
            "role": "candidate",
        },
    )
    assert dup_res.status_code == 409

    # Login succeeds
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": "new.nurse@test.example", "password": "StrongPassword123!"},
    )
    assert login_res.status_code == 200

    # /me succeeds with token
    me_res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "new.nurse@test.example"

    # Wrong password fails & logs audit entry
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "new.nurse@test.example", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401
    failed_audit = db_session.query(AuditLog).filter(AuditLog.action == "LOGIN_FAILED").first()
    assert failed_audit is not None

    # Data deletion workflow removes account
    del_res = client.delete("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert del_res.status_code == 200
    assert del_res.json()["status"] == "deleted"

    # Token is now rejected
    after_res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert after_res.status_code == 401


def test_demo_accounts_and_demo_delete_protection(client):
    demos = client.get("/api/v1/auth/demo-accounts").json()
    assert len(demos) >= 2
    # Security guarantee: never expose administrator credentials publicly
    assert all(d["role"] in {"candidate", "employer"} for d in demos)
    assert not any("admin" in d["email"].lower() for d in demos)

    ananya = next(d for d in demos if "ananya" in d["email"])
    login = client.post("/api/v1/auth/login", json={"email": ananya["email"], "password": ananya["password"]})
    assert login.status_code == 200
    token = login.json()["access_token"]
    del_res = client.delete("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert del_res.status_code == 400

    # Demo candidate cannot access privileged admin endpoints
    admin_check = client.get("/api/v1/admin/overview", headers={"Authorization": f"Bearer {token}"})
    assert admin_check.status_code == 403

    # Demo employer cannot view real (non-synthetic) registered candidates
    reg_real = client.post(
        "/api/v1/auth/register",
        json={
            "email": "real.private.nurse@test.example",
            "password": "StrongPassword123!",
            "full_name": "Private Nurse Real",
            "role": "candidate",
            "country_iso": "IN",
        },
    )
    assert reg_real.status_code == 201
    emp_demo = next(d for d in demos if d["role"] == "employer")
    emp_login = client.post("/api/v1/auth/login", json={"email": emp_demo["email"], "password": emp_demo["password"]})
    emp_token = emp_login.json()["access_token"]
    cands = client.get("/api/v1/jobs/employer/candidates?limit=100", headers={"Authorization": f"Bearer {emp_token}"})
    assert cands.status_code == 200
    names = [c["display_name"] for c in cands.json()["candidates"]]
    assert "Private Nurse Real" not in names

    # Clean up the temporary real user
    client.delete("/api/v1/auth/me", headers={"Authorization": f"Bearer {reg_real.json()['access_token']}"})
