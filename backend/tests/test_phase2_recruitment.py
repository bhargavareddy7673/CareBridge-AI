import io
import fitz

from app.services.resume_parser import generate_synthetic_sample_resumes


def _login(client, email: str, password: str) -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return res.json()["access_token"]


def test_resume_extraction_valid_and_error_cases(client, tmp_path):
    token = _login(client, "ananya.sharma@demo.carebridge.ai", "DemoNurse2026!")
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Valid synthetic PDF resume
    paths = generate_synthetic_sample_resumes(tmp_path)
    ananya_pdf = paths[0].read_bytes()
    res = client.post(
        "/api/v1/profiles/me/resume/extract",
        headers=headers,
        files={"file": ("ananya.pdf", ananya_pdf, "application/pdf")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["verification_status"] == "unverified_extracted"
    assert data["requires_user_review"] is True
    assert "Critical Care & ICU Monitoring" in data["skills"]
    assert data["years_experience"] >= 4.0

    # Confirm review updates profile explicitly
    confirm = client.put(
        "/api/v1/profiles/me",
        headers=headers,
        json={"mark_resume_reviewed": True, "skills": data["skills"]},
    )
    assert confirm.status_code == 200
    assert confirm.json()["resume_reviewed"] is True

    # 2. Unsupported file extension
    bad_ext = client.post(
        "/api/v1/profiles/me/resume/extract",
        headers=headers,
        files={"file": ("resume.docx", b"hello", "application/octet-stream")},
    )
    assert bad_ext.status_code == 400
    assert bad_ext.json()["detail"]["code"] == "UNSUPPORTED_FILE_TYPE"

    # 3. Corrupted PDF bytes
    bad_pdf = client.post(
        "/api/v1/profiles/me/resume/extract",
        headers=headers,
        files={"file": ("broken.pdf", b"%PDF-1.4\ncorrupt-payload", "application/pdf")},
    )
    assert bad_pdf.status_code == 400
    assert bad_pdf.json()["detail"]["code"] in {"CORRUPTED_PDF", "NO_EXTRACTABLE_TEXT"}

    # 4. Encrypted PDF
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), "Encrypted resume text")
    enc_bytes = doc.tobytes(encryption=fitz.PDF_ENCRYPT_AES_256, owner_pw="owner123", user_pw="secret123")
    doc.close()
    enc_res = client.post(
        "/api/v1/profiles/me/resume/extract",
        headers=headers,
        files={"file": ("locked.pdf", enc_bytes, "application/pdf")},
    )
    assert enc_res.status_code == 400
    assert enc_res.json()["detail"]["code"] == "ENCRYPTED_PDF"


def test_hybrid_matching_never_overrides_missing_license(client):
    token = _login(client, "ananya.sharma@demo.carebridge.ai", "DemoNurse2026!")
    res = client.get("/api/v1/jobs/matched", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    body = res.json()
    assert len(body["results"]) >= 3

    uk_icu = next(r for r in body["results"] if "Adult Intensive Care Unit" in r["title"])
    # Ananya has ICU skills (good semantic score) but lacks IELTS 7.0, CBT, OSCE, and NMC PIN
    assert uk_icu["semantic_score"] > 0.3
    assert uk_icu["tfidf_baseline_score"] >= 0.0
    assert uk_icu["eligibility_status"] != "ELIGIBLE"
    assert len(uk_icu["missing_requirements"]) >= 3
    assert "semantic score does NOT override licensing" in " ".join(uk_icu["reasons"])


def test_employer_vacancy_fraud_screening_and_ats_access_control(client):
    emp_uk_token = _login(client, "recruiter@nhs-royaldemo.uk.example", "DemoEmployer2026!")
    emp_ae_token = _login(client, "talent@alzahra-demo.ae.example", "DemoEmployer2026!")
    cand1_token = _login(client, "ananya.sharma@demo.carebridge.ai", "DemoNurse2026!")
    cand2_token = _login(client, "grace.mensah@demo.carebridge.ai", "DemoNurse2026!")

    # Clean job by verified UK employer
    clean_job = client.post(
        "/api/v1/jobs",
        headers={"Authorization": f"Bearer {emp_uk_token}"},
        json={
            "title": "Cardiac ICU Nurse — Band 5",
            "country_iso": "UK",
            "jurisdiction_code": "UK-NMC",
            "specialty": "Cardiac & Telemetry Nursing",
            "description": "Cardiac ICU registered nurse caring for post-operative cardiac telemetry patients.",
            "min_experience_years": 2.0,
            "required_language": "IELTS 7.0 or OET B",
            "required_license": "NMC PIN",
            "salary_range": "GBP 32,000 / year",
            "desired_skills": ["Cardiac Telemetry & ECG Interpretation"],
        },
    )
    assert clean_job.status_code == 201
    clean_id = clean_job.json()["id"]
    assert clean_job.json()["fraud_risk_level"] == "low"
    assert clean_job.json()["status"] == "open"

    # Suspicious job triggers fraud risk screening
    susp_job = client.post(
        "/api/v1/jobs",
        headers={"Authorization": f"Bearer {emp_uk_token}"},
        json={
            "title": "Immediate Hire RN — Guaranteed Visa",
            "country_iso": "UK",
            "jurisdiction_code": "UK-NMC",
            "specialty": "General Nursing",
            "description": "100% guaranteed visa and no exam required. Candidate pays upfront fee via wire transfer.",
            "min_experience_years": 0.0,
            "required_language": "None",
            "required_license": "bypass nmc",
            "salary_range": "GBP 90,000",
        },
    )
    assert susp_job.status_code == 201
    assert susp_job.json()["fraud_risk_level"] == "high"
    assert susp_job.json()["status"] == "flagged"

    # Candidate 2 applies to clean_id
    apply_res = client.post(
        "/api/v1/applications",
        headers={"Authorization": f"Bearer {cand2_token}"},
        json={"job_id": clean_id, "cover_note": "Passed CBT and OET Grade B; eager for Cardiac ICU."},
    )
    assert apply_res.status_code == 201
    app_id = apply_res.json()["id"]

    # Candidate 1 CANNOT view Candidate 2's application (IDOR protection)
    idor_cand = client.get(f"/api/v1/applications/{app_id}", headers={"Authorization": f"Bearer {cand1_token}"})
    assert idor_cand.status_code == 403

    # UAE employer CANNOT view or advance UK employer's application
    idor_emp = client.patch(
        f"/api/v1/applications/{app_id}/status",
        headers={"Authorization": f"Bearer {emp_ae_token}"},
        json={"status": "Shortlisted"},
    )
    assert idor_emp.status_code == 403

    # UK employer advances status and schedules interview
    shortlist = client.patch(
        f"/api/v1/applications/{app_id}/status",
        headers={"Authorization": f"Bearer {emp_uk_token}"},
        json={
            "status": "Interview scheduled",
            "interview_scheduled_at": "2026-12-18 10:00 UTC",
            "interview_notes": "Panel interview with Critical Care Matron.",
            "note": "Shortlisted for OSCE sponsorship track.",
        },
    )
    assert shortlist.status_code == 200
    assert shortlist.json()["status"] == "Interview scheduled"
    assert len(shortlist.json()["history"]) == 2


def test_job_filters_and_saved_jobs_persistence(client):
    token = _login(client, "ananya.sharma@demo.carebridge.ai", "DemoNurse2026!")
    headers = {"Authorization": f"Bearer {token}"}

    opts = client.get("/api/v1/jobs/filter-options")
    assert opts.status_code == 200
    opts_body = opts.json()
    assert any(r["value"] == "Registered Nurse" and r["supported"] is True for r in opts_body["roles"])
    assert any(r["value"] == "Doctor" and r["supported"] is False for r in opts_body["roles"])

    # Unsupported role returns empty cleanly without fabricating listings
    doc_res = client.get("/api/v1/jobs/matched?role=Doctor", headers=headers)
    assert doc_res.status_code == 200
    assert doc_res.json()["total_evaluated"] == 0

    # Real filter by country & search works
    uk_res = client.get(
        "/api/v1/jobs/matched?country_iso=UK&specialty=Critical%20Care&include_flagged=false",
        headers=headers,
    )
    assert uk_res.status_code == 200
    items = uk_res.json()["results"]
    assert len(items) >= 1
    assert all(j["country_iso"] == "UK" for j in items)
    job_id = items[0]["job_id"]

    # Save and unsave job
    save_res = client.post(f"/api/v1/jobs/{job_id}/save", headers=headers)
    assert save_res.status_code == 201
    saved_list = client.get("/api/v1/jobs/saved", headers=headers)
    assert saved_list.status_code == 200
    assert any(j["id"] == job_id for j in saved_list.json())

    saved_only = client.get("/api/v1/jobs/matched?saved_only=true", headers=headers)
    assert any(j["job_id"] == job_id and j["is_saved"] is True for j in saved_only.json()["results"])

    del_res = client.delete(f"/api/v1/jobs/{job_id}/save", headers=headers)
    assert del_res.status_code == 200
    assert del_res.json()["saved"] is False
