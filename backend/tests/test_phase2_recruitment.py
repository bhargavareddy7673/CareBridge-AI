import io
import fitz

from app.services.resume_parser import generate_synthetic_sample_resumes


def _login(client, email: str, password: str) -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return res.json()["access_token"]


def test_resume_extraction_valid_and_error_cases(client, tmp_path):
    client.post(
        "/api/v1/auth/register",
        json={"email": "resume_test1@example.com", "password": "TestPassword2026!", "full_name": "Resume Test 1", "role": "candidate"},
    )
    token = _login(client, "resume_test1@example.com", "TestPassword2026!")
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


def test_complete_ielts_component_validation_and_job_sorting(client, tmp_path):
    from app.services.eligibility_engine import evaluate_jurisdiction_eligibility

    # Rejects overall >= 7.0 + writing >= 6.5 when Reading or Listening < 7.0
    bad_reading = {
        "years_experience": 4.0,
        "qualifications": [{"degree_title": "BSc Nursing", "duration_years": 4.0}],
        "language_proficiency": {
            "IELTS_overall": 7.5,
            "IELTS_listening": 7.5,
            "IELTS_reading": 6.5,
            "IELTS_speaking": 7.5,
            "IELTS_writing": 7.0,
        },
        "exam_status": {"UK_CBT": True, "UK_OSCE": True},
        "registration_status": {"home_active_license": True, "good_standing": True, "NMC_eval": True, "NMC": False},
    }
    res_fail = evaluate_jurisdiction_eligibility(bad_reading, "UK", "UK-NMC")
    assert res_fail["eligibility_status"] != "ELIGIBLE"
    assert any(m["code"] == "UK_ENGLISH" and "Reading 6.5" in m["label"] for m in res_fail["missing_requirements"])

    # Accepts when all 4 bands meet NMC thresholds
    all_met = dict(bad_reading)
    all_met["language_proficiency"] = {
        "IELTS_overall": 7.0,
        "IELTS_listening": 7.0,
        "IELTS_reading": 7.0,
        "IELTS_speaking": 7.0,
        "IELTS_writing": 6.5,
    }
    all_met["registration_status"] = {**bad_reading["registration_status"], "NMC": True}
    res_ok = evaluate_jurisdiction_eligibility(all_met, "UK", "UK-NMC")
    assert res_ok["eligibility_status"] == "ELIGIBLE"

    # Resume parser extracts individual IELTS components from sample resume PDF
    client.post(
        "/api/v1/auth/register",
        json={"email": "resume_test2@example.com", "password": "TestPassword2026!", "full_name": "Resume Test 2", "role": "candidate"},
    )
    token = _login(client, "resume_test2@example.com", "TestPassword2026!")
    headers = {"Authorization": f"Bearer {token}"}
    paths = generate_synthetic_sample_resumes(tmp_path)
    ex = client.post(
        "/api/v1/profiles/me/resume/extract",
        headers=headers,
        files={"file": ("ananya.pdf", paths[0].read_bytes(), "application/pdf")},
    ).json()
    assert ex["language_proficiency"].get("IELTS_reading") == 7.0
    assert ex["language_proficiency"].get("IELTS_writing") == 6.0

    # Job sorting works cleanly
    sorted_exp = client.get("/api/v1/jobs/matched?sort_by=experience_asc&limit=10", headers=headers).json()["results"]
    exps = [j["min_experience_years"] for j in sorted_exp]
    assert exps == sorted(exps)


def test_intelligent_job_search_synonyms_typos_suggestions_and_guardrails(client):
    emp_uk_token = _login(client, "recruiter@nhs-royaldemo.uk.example", "DemoEmployer2026!")
    for spec, title, desc, skill in [
        (
            "Emergency & Trauma Nursing",
            "Registered Nurse — Emergency & Trauma",
            "UK emergency ward nurse providing urgent triage assessment and trauma stabilization.",
            "Emergency & Triage Assessment",
        ),
        (
            "Pediatric & Neonatal Nursing",
            "Registered Nurse — Pediatric & Neonatal",
            "Child and neonatal ward nurse holding pediatric life support certification.",
            "Pediatric Advanced Life Support (PALS)",
        ),
        (
            "Perioperative Nursing",
            "Registered Nurse — Perioperative",
            "Operating theatre surgical nurse supporting anaesthetic and scrub recovery workflows.",
            "Perioperative & Surgical Assistance",
        ),
    ]:
        created = client.post(
            "/api/v1/jobs",
            headers={"Authorization": f"Bearer {emp_uk_token}"},
            json={
                "title": title,
                "country_iso": "UK",
                "jurisdiction_code": "UK-NMC",
                "specialty": spec,
                "description": desc,
                "min_experience_years": 1.0,
                "required_language": "IELTS 7.0",
                "required_license": "UK NMC PIN",
                "salary_range": "GBP 32,000 - GBP 39,000 / year",
                "visa_sponsorship": True,
                "desired_skills": [skill],
            },
        )
        assert created.status_code == 201

    token = _login(client, "ananya.sharma@demo.carebridge.ai", "DemoNurse2026!")
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Dynamic grouped autocomplete on empty focus
    sugg_empty = client.get("/api/v1/jobs/search-suggestions", headers=headers)
    assert sugg_empty.status_code == 200
    s_body = sugg_empty.json()
    for group_key in ("job_titles", "specialties", "facilities", "locations", "skills"):
        assert len(s_body["groups"][group_key]) > 0
    assert s_body["supported_roles"][0]["value"] == "Registered Nurse"
    assert s_body["supported_roles"][0]["open_count"] > 0

    # Abbreviation suggestion ("ER" -> Emergency & Trauma, not random substring words)
    sugg_er = client.get("/api/v1/jobs/search-suggestions?q=ER", headers=headers).json()
    assert any("Emergency" in item["value"] for item in sugg_er["groups"]["specialties"])

    # Unsupported role detection inside suggestions
    sugg_doc = client.get("/api/v1/jobs/search-suggestions?q=Doctor", headers=headers).json()
    assert sugg_doc["unsupported_role_detected"] == "Doctor"
    assert sugg_doc["groups"]["job_titles"] == []

    # 2. Synonym, UK/US spelling, abbreviation, and semantic search
    icu_res = client.get("/api/v1/jobs/matched?search=ICU&include_flagged=false", headers=headers).json()
    crit_res = client.get("/api/v1/jobs/matched?search=Critical%20Care&include_flagged=false", headers=headers).json()
    assert icu_res["total_evaluated"] > 0 and crit_res["total_evaluated"] > 0
    assert icu_res["results"][0]["specialty"] == "Critical Care & ICU Nursing"

    er_res = client.get("/api/v1/jobs/matched?search=ER&include_flagged=false", headers=headers).json()
    assert er_res["total_evaluated"] > 0
    assert all("Emergency" in j["specialty"] for j in er_res["results"])

    rn_res = client.get("/api/v1/jobs/matched?search=RN&include_flagged=false", headers=headers).json()
    assert rn_res["total_evaluated"] == s_body["supported_roles"][0]["open_count"]

    ped_us = client.get("/api/v1/jobs/matched?search=Pediatric&include_flagged=false", headers=headers).json()
    ped_uk = client.get("/api/v1/jobs/matched?search=Paediatric&include_flagged=false", headers=headers).json()
    assert ped_us["total_evaluated"] > 0
    assert ped_us["total_evaluated"] == ped_uk["total_evaluated"]
    assert ped_uk["results"][0]["specialty"] == "Pediatric & Neonatal Nursing"

    ot_res = client.get("/api/v1/jobs/matched?search=OT&include_flagged=false", headers=headers).json()
    assert ot_res["total_evaluated"] > 0
    assert ot_res["results"][0]["specialty"] == "Perioperative Nursing"

    # Spelling tolerance ("Germny" -> Germany)
    de_res = client.get("/api/v1/jobs/matched?search=Germany&include_flagged=false", headers=headers).json()
    de_typo = client.get("/api/v1/jobs/matched?search=Germny&include_flagged=false", headers=headers).json()
    assert de_res["total_evaluated"] > 0
    assert de_typo["total_evaluated"] == de_res["total_evaluated"]
    assert all(j["country_iso"] == "DE" for j in de_typo["results"])
    assert de_typo["search_meta"]["corrected_terms"].get("germny") == "Germany"

    # MiniLM semantic phrasing ("breathing machine ventilator")
    sem_res = client.get(
        "/api/v1/jobs/matched?search=breathing%20machine%20ventilator&include_flagged=false",
        headers=headers,
    ).json()
    assert sem_res["total_evaluated"] > 0
    assert sem_res["results"][0]["specialty"] == "Critical Care & ICU Nursing"

    # 3. Unsupported professions & unrelated nonexistent queries return 0 honest results
    for unsup_q, expected_role in [("Doctor", "Doctor"), ("Pharmacist", "Pharmacist")]:
        u_res = client.get(f"/api/v1/jobs/matched?search={unsup_q}&include_flagged=false", headers=headers).json()
        assert u_res["total_evaluated"] == 0
        assert u_res["search_meta"]["unsupported_role_detected"] == expected_role

    for nonsense_q in ("astronaut", "quantum%20chef"):
        n_res = client.get(f"/api/v1/jobs/matched?search={nonsense_q}&include_flagged=false", headers=headers).json()
        assert n_res["total_evaluated"] == 0
        assert n_res["search_meta"]["match_mode"] == "no_match"

    # 4. Restrictive filter recovery counts global matches without fabricating hits
    mismatch = client.get(
        "/api/v1/jobs/matched?search=Berlin&country_iso=AE&include_flagged=false",
        headers=headers,
    ).json()
    assert mismatch["total_evaluated"] == 0
    assert mismatch["search_meta"]["unfiltered_search_count"] >= 1
    assert len(mismatch["search_meta"]["related_specialties"]) > 0
