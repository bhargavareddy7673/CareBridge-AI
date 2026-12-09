import json
from pathlib import Path


def test_security_headers_present(client):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"


def test_synthetic_dataset_and_eval_report_exist_and_labeled():
    gen_dir = Path(__file__).resolve().parents[1] / "data" / "generated"
    profiles = json.loads((gen_dir / "synthetic_profiles.json").read_text(encoding="utf-8"))
    jobs = json.loads((gen_dir / "synthetic_jobs.json").read_text(encoding="utf-8"))
    eval_cases = json.loads((gen_dir / "eval_cases.json").read_text(encoding="utf-8"))
    report = json.loads((gen_dir / "eval_report.json").read_text(encoding="utf-8"))

    assert len(profiles) == 500
    assert all(p["is_synthetic"] is True for p in profiles)
    assert len(jobs) == 200
    assert all(j["is_synthetic"] is True for j in jobs)
    assert len(eval_cases["eligibility_cases"]) == 60
    assert len(eval_cases["pathway_cases"]) == 25
    assert report["eligibility_evaluation"]["accuracy"] == 1.0
    assert report["pathway_optimization"]["feasibility_detection_accuracy"] == 1.0
    assert report["pathway_optimization"]["prerequisite_satisfaction_rate"] == 1.0


def test_admin_evaluation_endpoint_serves_report(client):
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@carebridge.ai", "password": "DemoAdmin2026!"},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    res = client.get(
        "/api/v1/admin/evaluation-report",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["available"] is True
    assert body["matching_comparison"]["queries_evaluated"] == 30
