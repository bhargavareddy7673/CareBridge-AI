"""Phase 7 regression suite: resume profession classification, negative false-positive cases,
separated technical vs clinical extraction, neutral profile defaults, and backend domain gates."""

import fitz

from app.services.resume_parser import extract_pdf_text, parse_resume_text


def _make_pdf_bytes(text: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    y = 48
    for line in text.strip().splitlines():
        page.insert_text((48, y), line, fontsize=10)
        y += 14
        if y > 760:
            page = doc.new_page()
            y = 48
    return doc.tobytes()


# ---------------------------------------------------------------------------
# 1–12: Comprehensive Synthetic Positive & Negative Resume Classification Suite
# ---------------------------------------------------------------------------


def test_case_01_experienced_icu_nurse():
    text = """
    Priya Menon, RN
    Summary
    Registered Nurse with 5 years of critical care experience in adult ICU wards.
    Education
    BSc Nursing, Christian Medical College Vellore, 2019
    Experience
    Senior ICU Staff Nurse, Apollo Hospitals, 2020 - 2025
    Skills
    Critical Care & ICU Monitoring, Mechanical Ventilation Support, Patient Assessment, Basic Life Support (BLS), ACLS
    Registrations & Language
    Indian Nursing Council Registration #88321
    IELTS Academic Overall 7.5 (L 7.5 R 7.5 W 7.0 S 7.5)
    """
    res = parse_resume_text(text)
    assert res["profession"] == "Registered Nurse"
    assert res["domain_supported_for_licensing"] is True
    assert res["specialization"] == "Critical Care & ICU Nursing"
    assert res["years_experience"] >= 4.0
    assert any(q["is_nursing_degree"] for q in res["qualifications"])
    assert "Critical Care & ICU Monitoring" in res["clinical_skills"]
    assert "Mechanical Ventilation Management" in res["clinical_skills"]
    assert any("Apollo" in org for org in res["employers"])


def test_case_02_fresher_nursing_graduate():
    text = """
    Aarti Sharma
    Fresher BSc Nursing graduate seeking an entry-level hospital ward position.
    Education
    B.Sc. Nursing (4-Year), AIIMS College of Nursing, 2025
    Clinical Rotations
    Student nurse clinical rotation at City Hospital (internship only, 0 years paid work experience).
    Skills
    Patient Assessment, Medication Administration, Basic Life Support (BLS)
    """
    res = parse_resume_text(text)
    assert res["profession"] == "Registered Nurse"
    assert res["domain_supported_for_licensing"] is True
    assert len(res["nursing_qualifications"]) >= 1
    assert res["years_experience"] in (0.0, None)
    assert "Basic Life Support (BLS)" in res["clinical_skills"]


def test_case_03_emergency_department_nurse():
    text = """
    Daniel Okafor
    Registered Nurse — Emergency & Trauma Department
    Education
    BSc Nursing, University of Lagos, 2021
    Experience
    Staff Nurse, St. Nicholas Hospital Emergency Department, 2021 - 2024
    3 years clinical experience in triage, trauma care, and acute resuscitation.
    Skills
    Emergency Triage & Trauma Care, Vital Signs Monitoring, IV Cannulation
    Certifications
    ACLS, Basic Life Support (BLS)
    """
    res = parse_resume_text(text)
    assert res["profession"] == "Registered Nurse"
    assert res["specialization"] == "Emergency & Trauma Nursing"
    assert "Emergency & Triage Assessment" in res["clinical_skills"]


def test_case_04_doctor_classification_not_nurse():
    text = """
    Dr. Rohan Deshmukh, MBBS, MD
    Consultant Internal Medicine Physician with 6 years hospital practice.
    Education
    MBBS, Seth GS Medical College, 2016
    MD General Medicine, KEM Hospital Mumbai, 2019
    Experience
    Resident Physician, Fortis Memorial Hospital, 2019 - 2025
    Skills
    Differential Diagnosis, Inpatient Care, ACLS
    """
    res = parse_resume_text(text)
    assert res["profession"] == "Doctor"
    assert res["domain_supported_for_licensing"] is False
    assert res["nursing_qualifications"] == []
    assert "Critical Care & ICU Monitoring" not in res["clinical_skills"]
    assert "Critical Care" not in res["specialization"]


def test_case_05_pharmacist_classification():
    text = """
    Meera Iyer, Pharm.D
    Licensed Clinical Pharmacist specialising in hospital formulary and antimicrobial stewardship.
    Education
    Pharm.D, Manipal College of Pharmaceutical Sciences, 2022
    Experience
    Clinical Pharmacist, Narayana Health Hospital, 2022 - 2025
    Skills
    Medication Reconciliation, Drug Interaction Screening, Clinical Pharmacy
    """
    res = parse_resume_text(text)
    assert res["profession"] == "Pharmacist"
    assert res["domain_supported_for_licensing"] is False
    assert res["nursing_qualifications"] == []


def test_case_06_ai_data_science_student_zero_nursing_false_positives():
    text = """
    Arjun Varma
    arjun.varma.test@example.com
    Career Objective
    Final-year undergraduate following an industry-aligned curriculum with strong accuracy and meticulous code review.
    Education
    B.Tech in Artificial Intelligence and Data Science, Horizon Institute of Technology (2022 - 2026)
    Technical Skills
    Python, PyTorch, TensorFlow, Scikit-Learn, SQL, FastAPI, Docker
    Natural Language Processing (NLP), Sentence Transformers, Computer Vision, CNN, U-Net
    Projects
    1. Brain Tumor Segmentation using U-Net and PyTorch for automated medical imaging analysis.
    2. Real-time Server Log Anomaly Detection and Monitoring pipeline using FastAPI.
    3. Extracurricular Resume Search Engine using Sentence Transformers embeddings and FAISS.
    Certifications
    DeepLearning.AI Machine Learning Specialization
    """
    res = parse_resume_text(text)
    assert res["profession"] == "Engineering / Technology"
    assert res["domain_supported_for_licensing"] is False
    assert res["nursing_qualifications"] == []
    assert res["clinical_skills"] == []
    assert res["skills"] == []
    assert "Critical Care" not in res["specialization"]
    assert "ICU" not in res["specialization"]
    assert res["experience_status"] == "not_specified"
    assert res["years_experience"] is None
    assert len(res["projects"]) >= 2
    assert "Python" in res["technical_skills"]
    assert "PyTorch" in res["technical_skills"]
    assert "U-Net" in res["technical_skills"]
    assert "Sentence Transformers" in res["technical_skills"]
    # Candidate name, degree names, and ML models must NEVER leak into employers/organizations
    joined_orgs = " ".join(res["employers"] + res["detected_organizations"]).lower()
    assert "arjun" not in joined_orgs
    assert "varma" not in joined_orgs
    assert "u-net" not in joined_orgs
    assert "sentence transformers" not in joined_orgs
    assert "b.tech" not in joined_orgs


def test_case_07_software_engineer_monitoring_and_detection_projects():
    text = """
    Sneha Patel
    Backend Software Engineer
    Education
    B.E. Computer Science and Engineering, 2020
    Experience
    Software Engineer, Acme Cloud Systems, 2020 - 2024 (4 years experience)
    Projects & Responsibilities
    Built latency monitoring dashboards, network intrusion detection rules, and distributed tracing in Python and Go.
    Technical Skills
    Python, Go, Kubernetes, Docker, PostgreSQL, Prometheus, Anomaly Detection
    """
    res = parse_resume_text(text)
    assert res["profession"] == "Engineering / Technology"
    assert res["domain_supported_for_licensing"] is False
    assert res["clinical_skills"] == []
    assert res["nursing_qualifications"] == []
    assert "Critical Care" not in res["specialization"]


def test_case_08_healthcare_software_engineer_without_clinical_quals():
    text = """
    Vikram Nair
    Senior Health-Tech Software Engineer
    Education
    M.Tech in Data Science, IIIT Hyderabad, 2021
    Experience
    Senior Software Developer, MedData Analytics Pvt Ltd, 2021 - 2025
    Designed HL7 FHIR ingestion APIs, hospital bed telemetry monitoring pipelines, and CNN retinal imaging classifiers.
    Technical Skills
    Python, PyTorch, CNN, U-Net, NLP, FastAPI, HL7, FHIR, AWS
    """
    res = parse_resume_text(text)
    assert res["profession"] == "Engineering / Technology"
    assert res["domain_supported_for_licensing"] is False
    assert res["nursing_qualifications"] == []
    assert res["clinical_skills"] == []


def test_case_09_accountant_resume():
    text = """
    Kavita Krishnan, CA
    Chartered Accountant with 5 years experience in corporate taxation and statutory audits.
    Education
    B.Com (Honours), Delhi University, 2019
    Chartered Accountant (ICAI), 2021
    Experience
    Senior Tax Associate, Deloitte India, 2021 - 2025
    Skills
    IFRS, Statutory Audit, Financial Modeling, Tally, Excel
    """
    res = parse_resume_text(text)
    assert res["profession"] == "Other Profession"
    assert res["domain_supported_for_licensing"] is False
    assert res["nursing_qualifications"] == []
    assert res["clinical_skills"] == []


def test_case_10_insufficient_information_resume():
    text = """
    Alex Mercer
    alex@example.com
    Motivated professional open to learning and international opportunities.
    """
    res = parse_resume_text(text)
    assert res["profession"] == "Unknown or Insufficient Information"
    assert res["requires_profession_confirmation"] is True
    assert res["domain_supported_for_licensing"] is False
    assert res["clinical_skills"] == []
    assert res["years_experience"] is None


def test_case_11_empty_or_corrupted_pdf_handled_cleanly():
    for bad_bytes, fname in [
        (b"", "empty.pdf"),
        (b"%PDF-1.4\nnot valid binary data", "corrupted.pdf"),
    ]:
        raised = False
        try:
            extract_pdf_text(bad_bytes, fname)
        except ValueError as exc:
            raised = True
            assert str(exc)  # Readable error message
        assert raised is True

    blank_doc = fitz.open()
    blank_doc.new_page()
    blank_bytes = blank_doc.tobytes()
    raised_blank = False
    try:
        extract_pdf_text(blank_bytes, "blank.pdf")
    except ValueError:
        raised_blank = True
    assert raised_blank is True


def test_case_12_ambiguous_abbreviations_no_false_positive_nursing():
    # Technical/ambiguous text containing OT (optimization), ED (encoder-decoder),
    # RN (random numbers / React Native), accuracy, curriculum — must NOT fabricate nursing skills
    text = """
    Nikhil Verma
    Research Intern
    Worked on OT optimization algorithms, ED encoder-decoder models, and RN performance benchmarks.
    Followed a rigorous curriculum with high model accuracy and monitoring scripts.
    Education
    B.Tech Computer Science, 2025
    Skills
    Python, PyTorch, C++, Machine Learning, NLP
    """
    res = parse_resume_text(text)
    assert res["profession"] == "Engineering / Technology"
    assert res["clinical_skills"] == []
    assert "Critical Care & ICU Monitoring" not in res["skills"]
    assert "Critical Care" not in res["specialization"]
    assert res["nursing_qualifications"] == []


# ---------------------------------------------------------------------------
# End-to-End API Flow: New Account -> AI Resume -> Profile Save -> Backend Gates
# ---------------------------------------------------------------------------


def test_new_user_registration_to_ai_resume_and_backend_safeguards(client):
    email = "e2e_ai_student_phase7@example.com"
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "full_name": "Arjun Varma",
            "role": "candidate",
            "country_iso": "IN",
        },
    )
    assert reg.status_code == 201, reg.text
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Verify brand-new account does NOT carry nursing defaults
    prof = client.get("/api/v1/profiles/me", headers=headers)
    assert prof.status_code == 200
    pdata = prof.json()
    assert pdata["profession"] == "Unknown / Pending Confirmation"
    assert pdata["specialization"] == ""
    assert pdata["years_experience"] is None
    assert pdata["experience_status"] == "not_specified"
    assert pdata["skills"] == []
    assert pdata["preferred_countries"] == []
    assert pdata["domain_supported_for_licensing"] is False

    # 2. Upload AI & Data Science B.Tech PDF resume
    pdf_bytes = _make_pdf_bytes(
        """
        Arjun Varma
        B.Tech Artificial Intelligence and Data Science undergraduate
        Education
        B.Tech in Artificial Intelligence and Data Science, Horizon Institute of Technology, 2026
        Technical Skills
        Python, PyTorch, CNN, U-Net, Sentence Transformers, NLP
        Projects
        Medical Imaging Tumor Detection using U-Net and anomaly monitoring with FastAPI.
        Extracurricular curriculum project achieving 94% accuracy.
        """
    )
    ext = client.post(
        "/api/v1/profiles/me/resume/extract",
        headers=headers,
        files={"file": ("arjun_ai_resume.pdf", pdf_bytes, "application/pdf")},
    )
    assert ext.status_code == 200, ext.text
    ex = ext.json()
    assert ex["profession"] == "Engineering / Technology"
    assert ex["domain_supported_for_licensing"] is False
    assert ex["nursing_qualifications"] == []
    assert ex["skills"] == []
    assert ex["clinical_skills"] == []
    assert "Critical Care" not in ex["specialization"]
    assert "U-Net" in ex["technical_skills"]
    assert "Sentence Transformers" in ex["technical_skills"]
    assert "U-Net" not in ex["employers"]
    assert "Arjun Varma" not in ex["employers"]

    # Profile remains unchanged until user confirms
    prof_before_save = client.get("/api/v1/profiles/me", headers=headers).json()
    assert prof_before_save["profession"] == "Unknown / Pending Confirmation"

    # 3. Confirm and Save Profile
    save_res = client.put(
        "/api/v1/profiles/me",
        headers=headers,
        json={
            "display_name": "Arjun Varma",
            "profession": ex["profession"],
            "specialization": ex["specialization"],
            "years_experience": ex["years_experience"],
            "skills": ex["skills"],
            "qualifications": [
                {
                    "degree_title": q["degree_title"],
                    "institution": q.get("institution", ""),
                    "country": "IN",
                    "completion_year": q.get("completion_year"),
                    "duration_years": q.get("duration_years", 4.0),
                }
                for q in ex["qualifications"]
            ],
            "mark_resume_reviewed": True,
        },
    )
    assert save_res.status_code == 200, save_res.text
    saved = save_res.json()
    assert saved["profession"] == "Engineering / Technology"
    assert saved["years_experience"] is None
    assert saved["skills"] == []
    assert saved["domain_supported_for_licensing"] is False

    # 4. Verify backend safeguards across recommendations, evaluations, applications, roadmaps, and Digital Twin
    rec_only = client.get("/api/v1/jobs/matched?recommended_only=true", headers=headers)
    assert rec_only.status_code == 200
    assert rec_only.json()["personalized_recommendations_available"] is False
    assert rec_only.json()["results"] == []

    browse = client.get("/api/v1/jobs/matched?limit=3", headers=headers)
    assert browse.status_code == 200
    assert browse.json()["personalized_recommendations_available"] is False
    assert len(browse.json()["results"]) >= 1
    first_job_id = browse.json()["results"][0]["job_id"]
    for item in browse.json()["results"]:
        assert item["eligibility_status"] == "ASSESSMENT_UNAVAILABLE"
        assert item["is_recommended_for_profile"] is False

    detail_eval = client.get(f"/api/v1/jobs/{first_job_id}/evaluate", headers=headers)
    assert detail_eval.status_code == 200
    assert detail_eval.json()["evaluation"]["eligibility_status"] == "ASSESSMENT_UNAVAILABLE"

    # Application to RN-only job is blocked on backend
    apply_res = client.post(
        "/api/v1/applications",
        headers=headers,
        json={"job_id": first_job_id, "cover_note": "Testing gate"},
    )
    assert apply_res.status_code == 400
    assert "Registered Nurse" in apply_res.json()["detail"] or "not accepting applications" in apply_res.json()["detail"]

    baseline = client.get("/api/v1/innovation/digital-twin/baseline", headers=headers)
    assert baseline.status_code == 200
    assert baseline.json()["assessment_supported"] is False
    assert baseline.json()["eligibility_matrix"] == []

    sim = client.post(
        "/api/v1/innovation/digital-twin/simulate",
        headers=headers,
        json={"target_country_code": "UK", "target_jurisdiction_code": "UK-NMC"},
    )
    assert sim.status_code == 200
    assert sim.json()["assessment_supported"] is False

    opt = client.post(
        "/api/v1/innovation/pathway-optimizer",
        headers=headers,
        json={"target_country_code": "UK", "budget_usd": 2500, "available_weeks": 30},
    )
    assert opt.status_code == 200
    assert opt.json()["assessment_supported"] is False
    assert opt.json()["pathways"] == []

    # Clean up test user via GDPR self-delete
    del_res = client.delete("/api/v1/auth/me", headers=headers)
    assert del_res.status_code == 200
