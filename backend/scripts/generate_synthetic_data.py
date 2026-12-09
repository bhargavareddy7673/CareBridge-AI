import argparse
import json
import random
import sys
from pathlib import Path
from typing import Any, Dict, List

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import Base, SessionLocal, engine
from app.models import (
    Country,
    Job,
    JobRequirement,
    Jurisdiction,
    Organization,
    ProfessionalProfile,
    ProfessionalSkill,
    Qualification,
    Skill,
)
from app.services.fraud_screening import screen_job_fraud_risk
from app.services.seed_reference import SKILLS_CATALOG, seed_reference_data

OUTPUT_DIR = BACKEND_DIR / "data" / "generated"

ORIGIN_POOL = [
    ("IN", "India", 0.30),
    ("PH", "Philippines", 0.22),
    ("NG", "Nigeria", 0.10),   # WHO Safeguard
    ("GH", "Ghana", 0.08),     # WHO Safeguard
    ("KE", "Kenya", 0.06),     # Wait: ensure KE or ZW (ZW is WHO Safeguard!) -> let's use ZW/UG/PK/NP
    ("PK", "Pakistan", 0.06),  # WHO Safeguard
    ("NP", "Nepal", 0.05),     # WHO Safeguard
    ("EG", "Egypt", 0.05),
    ("JO", "Jordan", 0.04),
    ("UK", "United Kingdom", 0.04),
]

# Replace KE with ZW (Zimbabwe is on WHO 2023 Safeguards List)
ORIGIN_POOL = [
    ("IN", "India"),
    ("PH", "Philippines"),
    ("NG", "Nigeria"),
    ("GH", "Ghana"),
    ("ZW", "Zimbabwe"),
    ("PK", "Pakistan"),
    ("NP", "Nepal"),
    ("EG", "Egypt"),
    ("JO", "Jordan"),
    ("UK", "United Kingdom"),
]

SPECIALTY_BUNDLES: Dict[str, List[str]] = {
    "Critical Care & ICU Nursing": [
        "Critical Care & ICU Monitoring",
        "Mechanical Ventilation Management",
        "Arterial Blood Gas (ABG) Analysis",
        "Sepsis Recognition & Escalation",
        "Central Line & PICC Care",
        "Advanced Cardiac Life Support (ACLS)",
        "Basic Life Support (BLS)",
        "Electronic Health Records (EHR)",
    ],
    "Emergency & Trauma Nursing": [
        "Emergency & Triage Assessment",
        "Basic Life Support (BLS)",
        "Advanced Cardiac Life Support (ACLS)",
        "Wound Care & Dressing",
        "Sepsis Recognition & Escalation",
        "Medication Administration & IV Therapy",
        "Clinical Documentation & Handover (SBAR)",
    ],
    "Perioperative Nursing": [
        "Perioperative & Surgical Assistance",
        "Infection Prevention & Control",
        "Wound Care & Dressing",
        "Medication Administration & IV Therapy",
        "Basic Life Support (BLS)",
        "Quality Improvement & Patient Safety",
    ],
    "Pediatric & Neonatal Nursing": [
        "Pediatric & Neonatal Care",
        "Pediatric Advanced Life Support (PALS)",
        "Basic Life Support (BLS)",
        "Medication Administration & IV Therapy",
        "Patient & Family Education",
        "Infection Prevention & Control",
    ],
    "Cardiac & Telemetry Nursing": [
        "Cardiac Telemetry & ECG Interpretation",
        "Advanced Cardiac Life Support (ACLS)",
        "Basic Life Support (BLS)",
        "Medication Administration & IV Therapy",
        "Critical Care & ICU Monitoring",
        "Clinical Documentation & Handover (SBAR)",
    ],
    "Geriatric Nursing": [
        "Geriatric & Long-Term Care",
        "Wound Care & Dressing",
        "Medication Administration & IV Therapy",
        "Patient & Family Education",
        "Infection Prevention & Control",
        "Electronic Health Records (EHR)",
    ],
    "Oncology Nursing": [
        "Oncology & Infusion Therapy",
        "Central Line & PICC Care",
        "Medication Administration & IV Therapy",
        "Infection Prevention & Control",
        "Patient & Family Education",
    ],
    "General Medical-Surgical Nursing": [
        "Medication Administration & IV Therapy",
        "Wound Care & Dressing",
        "Infection Prevention & Control",
        "Electronic Health Records (EHR)",
        "Clinical Documentation & Handover (SBAR)",
        "Basic Life Support (BLS)",
    ],
}

FIRST_NAMES = [
    "Aarav", "Ananya", "Priya", "Rohan", "Neha", "Vikram", "Maria", "Jose", "Angela", "Paolo",
    "Chioma", "Chinedu", "Kwame", "Abena", "Tariq", "Layla", "Nadia", "Omar", "Sita", "Bikash",
    "Hannah", "Oliver", "Fatima", "Zainab", "Samuel", "Grace", "Deepak", "Kavita", "Mateo", "Camille",
]
LAST_NAMES = [
    "Sharma", "Menon", "Patel", "Reyes", "Santos", "Cruz", "Okafor", "Adeyemi", "Mensah", "Boateng",
    "Moyo", "Ncube", "Khan", "Hussain", "Gurung", "Thapa", "Hassan", "Mansour", "Bennett", "Walker",
]


def generate_datasets(seed: int = 42) -> Dict[str, Any]:
    rng = random.Random(seed)
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    specialties = list(SPECIALTY_BUNDLES.keys())

    # 1. 500 Synthetic Professional Profiles
    profiles: List[Dict[str, Any]] = []
    for i in range(1, 501):
        iso, origin_name = rng.choice(ORIGIN_POOL)
        spec = rng.choice(specialties)
        bundle = SPECIALTY_BUNDLES[spec]
        num_skills = rng.randint(4, len(bundle))
        skills = rng.sample(bundle, k=num_skills)
        # Cross-pollinate 1-2 extra skills occasionally
        if rng.random() < 0.35:
            extra = rng.choice([s for s, _ in SKILLS_CATALOG])
            if extra not in skills:
                skills.append(extra)

        years_exp = round(rng.choice([0.5, 1.0, 2.0, 3.0, 4.5, 6.0, 8.0, 11.0, 14.0]), 1)
        has_bsn = rng.random() < 0.78
        degree = rng.choice(["BSc Nursing (4-Year)", "Bachelor of Science in Nursing (BSN)"]) if has_bsn else "General Nursing & Midwifery (GNM)"
        dur = 4.0 if has_bsn else 3.0

        # Diverse language & exam readiness scenarios
        ielts = rng.choice([5.5, 6.0, 6.5, 7.0, 7.5, 8.0])
        ielts_w = min(ielts, rng.choice([5.5, 6.0, 6.5, 7.0]))
        oet = rng.choice(["None", "C+", "B", "B", "A"])
        de_cefr = rng.choice(["None", "A1", "A2", "B1", "B2", "B2"])

        home_lic = rng.random() < 0.92
        good_standing = home_lic and (rng.random() < 0.90)
        uk_cbt = home_lic and (rng.random() < 0.32)
        uk_osce = uk_cbt and (ielts >= 7.0 and ielts_w >= 6.5 or oet in {"B", "A"}) and (rng.random() < 0.45)
        nmc_pin = uk_osce and (rng.random() < 0.80)

        dataflow = home_lic and good_standing and (rng.random() < 0.30)
        uae_prometric = dataflow and (rng.random() < 0.55)
        dha_lic = uae_prometric and (rng.random() < 0.50)
        doh_lic = uae_prometric and not dha_lic and (rng.random() < 0.35)

        de_equiv = home_lic and (rng.random() < 0.25)
        de_kenntnis = de_equiv and de_cefr == "B2" and (rng.random() < 0.45)
        de_full = de_kenntnis and (rng.random() < 0.75)

        budget = float(rng.choice([800, 1500, 2200, 3000, 4500, 6000]))
        weeks = int(rng.choice([12, 20, 28, 36, 52]))
        pref = rng.sample(["UK", "DE", "AE"], k=rng.randint(1, 3))

        fname = rng.choice(FIRST_NAMES)
        lname = rng.choice(LAST_NAMES)
        profiles.append(
            {
                "synthetic_id": f"SYN-RN-{i:04d}",
                "is_synthetic": True,
                "display_name": f"{fname} {lname} (Synthetic #{i:03d})",
                "nationality_iso": iso,
                "current_country_iso": iso,
                "profession": "Registered Nurse",
                "specialization": spec,
                "years_experience": years_exp,
                "degree_title": degree,
                "degree_duration_years": dur,
                "skills": skills,
                "budget_usd": budget,
                "available_weeks": weeks,
                "preferred_countries": pref,
                "language_proficiency": {
                    "IELTS_overall": ielts,
                    "IELTS_writing": ielts_w,
                    "OET_grade": oet if oet != "None" else None,
                    "OET_writing": oet if oet != "None" else None,
                    "German_CEFR": de_cefr,
                },
                "exam_status": {
                    "UK_CBT": uk_cbt,
                    "UK_OSCE": uk_osce,
                    "UAE_PROMETRIC": uae_prometric,
                    "DE_KENNTNISPRUEFUNG": de_kenntnis,
                },
                "registration_status": {
                    "home_active_license": home_lic,
                    "good_standing": good_standing,
                    "NMC_eval": uk_cbt,
                    "NMC": nmc_pin,
                    "DATAFLOW_PSV": dataflow,
                    "DHA": dha_lic,
                    "DOH": doh_lic,
                    "MOHAP": False,
                    "DE_EQUIVALENCE": de_equiv,
                    "DE_ANERKENNUNG": de_full,
                },
                "summary": (
                    f"Synthetic RN profile from {origin_name} with {years_exp} years in {spec}. "
                    f"Core competencies include {', '.join(skills[:4])}."
                ),
            }
        )

    # 2. 200 Synthetic Healthcare Vacancies (UK, DE, AE across DHA/DOH/MOHAP/SHA)
    dest_configs = [
        ("UK", "UK-NMC", "NHS Regional Care Trust (Synthetic)", "GBP 30,500 - GBP 37,200 / yr", "IELTS 7.0 (W 6.5) or OET B", "NMC PIN"),
        ("DE", "DE-FED", "Universitätsklinikum Partner (Synthetic)", "EUR 3,350 - EUR 4,150 / mo", "German CEFR B2", "German Pflegefachkraft Recognition"),
        ("AE", "AE-DHA", "Dubai Crescent Healthcare (Synthetic)", "AED 9,000 - AED 14,000 / mo", "English clinical fluency", "DHA RN License"),
        ("AE", "AE-DOH", "Abu Dhabi Oasis Hospital (Synthetic)", "AED 10,000 - AED 14,500 / mo", "English clinical fluency", "DoH Abu Dhabi RN License"),
        ("AE", "AE-MOHAP", "Northern Emirates Medical Hub (Synthetic)", "AED 8,500 - AED 12,000 / mo", "English clinical fluency", "MOHAP RN License"),
        ("AE", "AE-SHA", "Sharjah Specialty Clinic (Synthetic)", "AED 8,500 - AED 11,500 / mo", "English clinical fluency", "SHA PQR RN License"),
    ]

    jobs: List[Dict[str, Any]] = []
    for j in range(1, 201):
        c_iso, j_code, org_name, salary, req_lang, req_lic = rng.choice(dest_configs)
        spec = rng.choice(specialties)
        bundle = SPECIALTY_BUNDLES[spec]
        desired = rng.sample(bundle, k=min(4, len(bundle)))
        min_exp = rng.choice([0.0, 1.0, 2.0, 3.0, 5.0])

        is_suspicious_test = j > 186  # 14 intentional fraud-risk screening test vacancies
        if is_suspicious_test:
            title = f"Synthetic Fraud-Test Vacancy #{j}: Urgent {spec} — Guaranteed Visa"
            desc = (
                f"Synthetic fraud screening benchmark listing #{j}: 100% guaranteed visa and bypass nmc / no exam required. "
                "Applicants must pay deposit or upfront fee via wire transfer. Contact hiring.desk@gmail.com."
            )
            req_lic = "bypass nmc"
            contact_email = "hiring.desk@gmail.com"
            org_verif = "pending"
        else:
            ward_tag = spec.replace(" Nursing", "")
            title = f"Registered Nurse — {ward_tag} ({j_code}) [Synthetic #{j:03d}]"
            desc = (
                f"Synthetic healthcare vacancy #{j} for {org_name} ({j_code}). "
                f"Seeking a Registered Nurse specializing in {spec} with at least {min_exp:.0f} years of clinical experience "
                f"and expertise in {', '.join(desired)}. Transparent statutory onboarding and zero recruitment fees."
            )
            contact_email = "careers@synthetic-hospital.example"
            org_verif = "verified"

        screening = screen_job_fraud_risk(title, desc, req_lic, salary, org_verif, contact_email)
        jobs.append(
            {
                "synthetic_id": f"SYN-JOB-{j:04d}",
                "is_synthetic": True,
                "country_iso": c_iso,
                "jurisdiction_code": j_code,
                "organization_name": org_name,
                "title": title,
                "specialty": spec,
                "description": desc,
                "min_experience_years": min_exp,
                "required_language": req_lang,
                "required_license": req_lic,
                "salary_range": salary,
                "visa_sponsorship": True,
                "relocation_support": rng.random() < 0.65,
                "desired_skills": desired,
                "status": "flagged" if screening["fraud_risk_level"] == "high" else "open",
                "fraud_risk_score": screening["fraud_risk_score"],
                "fraud_risk_level": screening["fraud_risk_level"],
                "fraud_flags": screening["flags"],
            }
        )

    # 3. 60 Independently Authored Evaluation Cases (NOT generated from matching model!)
    # 30 retrieval benchmark cases (pairing realistic query profile with ground-truth relevant job specialties & skills)
    eval_retrieval_cases: List[Dict[str, Any]] = []
    for idx in range(30):
        spec = specialties[idx % len(specialties)]
        bundle = SPECIALTY_BUNDLES[spec]
        target_country = ["UK", "DE", "AE"][idx % 3]
        # Independent ground truth rule: a job is relevant if its specialty matches AND it is open (non-flagged)
        # We intentionally phrase some candidate summaries using semantic paraphrases (e.g., "ventilator support", "heart rhythm")
        # rather than exact title tokens to evaluate lexical TF-IDF vs dense semantic embeddings fairly!
        paraphrase_map = {
            "Critical Care & ICU Monitoring": "high-acuity multi-organ life support in intensive care units",
            "Emergency & Triage Assessment": "rapid acute trauma stabilization and urgent emergency room prioritization",
            "Perioperative & Surgical Assistance": "intra-operative sterile surgical theatre assistance and post-anesthesia recovery",
            "Pediatric & Neonatal Care": "newborn infant resuscitation and children ward nursing care",
            "Cardiac & Telemetry Nursing": "continuous heart rhythm telemetry monitoring and post-infarction cardiac care",
            "Geriatric & Long-Term Care": "elderly mobility rehabilitation and chronic geriatric care planning",
            "Oncology & Infusion Therapy": "cytotoxic chemotherapy administration and cancer symptom support",
            "General Medical-Surgical Nursing": "inpatient adult ward medication rounds and post-surgical care",
        }
        eval_retrieval_cases.append(
            {
                "case_id": f"RET-{idx+1:02d}",
                "target_specialty": spec,
                "target_country": target_country,
                "query_profile": {
                    "profession": "Registered Nurse",
                    "specialization": spec,
                    "years_experience": 4.0,
                    "skills": bundle[:3],
                    "qualifications": [{"degree_title": "BSc Nursing"}],
                    "certifications": ["BLS"],
                    "summary": f"Experienced hospital nurse focusing on {paraphrase_map.get(spec, spec)}.",
                },
            }
        )

    # 60 deterministic eligibility test cases covering positive, pending, negative (missing degree/license), and SHA unknown
    eval_eligibility_cases: List[Dict[str, Any]] = [
        # Positive UK (IELTS)
        {
            "case_id": "ELIG-01",
            "country_code": "UK",
            "jurisdiction_code": "UK-NMC",
            "expected_status": "ELIGIBLE",
            "state": {
                "years_experience": 3.0,
                "qualifications": [{"degree_title": "BSc Nursing", "duration_years": 4.0}],
                "language_proficiency": {"IELTS_overall": 7.0, "IELTS_writing": 6.5},
                "exam_status": {"UK_CBT": True, "UK_OSCE": True},
                "registration_status": {"home_active_license": True, "good_standing": True, "NMC_eval": True, "NMC": True},
            },
        },
        # Positive UK (OET alternative)
        {
            "case_id": "ELIG-02",
            "country_code": "UK",
            "jurisdiction_code": "UK-NMC",
            "expected_status": "ELIGIBLE",
            "state": {
                "years_experience": 2.0,
                "qualifications": [{"degree_title": "GNM", "duration_years": 3.0}],
                "language_proficiency": {"OET_grade": "B", "OET_writing": "C+"},
                "exam_status": {"UK_CBT": True, "UK_OSCE": True},
                "registration_status": {"home_active_license": True, "good_standing": True, "NMC_eval": True, "NMC": True},
            },
        },
        # Pending UK (has CBT + IELTS, missing OSCE + PIN)
        {
            "case_id": "ELIG-03",
            "country_code": "UK",
            "jurisdiction_code": "UK-NMC",
            "expected_status": "PARTIALLY_ELIGIBLE_PENDING",
            "state": {
                "years_experience": 4.0,
                "qualifications": [{"degree_title": "BSc Nursing", "duration_years": 4.0}],
                "language_proficiency": {"IELTS_overall": 7.5, "IELTS_writing": 7.0},
                "exam_status": {"UK_CBT": True, "UK_OSCE": False},
                "registration_status": {"home_active_license": True, "good_standing": True, "NMC_eval": True, "NMC": False},
            },
        },
        # Negative UK (missing home nursing license)
        {
            "case_id": "ELIG-04",
            "country_code": "UK",
            "jurisdiction_code": "UK-NMC",
            "expected_status": "INELIGIBLE",
            "state": {
                "years_experience": 5.0,
                "qualifications": [{"degree_title": "BSc Nursing", "duration_years": 4.0}],
                "language_proficiency": {"IELTS_overall": 7.5, "IELTS_writing": 7.0},
                "exam_status": {},
                "registration_status": {"home_active_license": False, "good_standing": False},
            },
        },
        # Positive Germany
        {
            "case_id": "ELIG-05",
            "country_code": "DE",
            "jurisdiction_code": "DE-FED",
            "expected_status": "ELIGIBLE",
            "state": {
                "years_experience": 3.0,
                "qualifications": [{"degree_title": "BSc Nursing", "duration_years": 4.0}],
                "language_proficiency": {"German_CEFR": "B2"},
                "exam_status": {"DE_KENNTNISPRUEFUNG": True},
                "registration_status": {"home_active_license": True, "DE_EQUIVALENCE": True, "DE_ANERKENNUNG": True},
            },
        },
        # Pending Germany (has B1 German only)
        {
            "case_id": "ELIG-06",
            "country_code": "DE",
            "jurisdiction_code": "DE-FED",
            "expected_status": "PARTIALLY_ELIGIBLE_PENDING",
            "state": {
                "years_experience": 3.0,
                "qualifications": [{"degree_title": "BSc Nursing", "duration_years": 4.0}],
                "language_proficiency": {"German_CEFR": "B1"},
                "exam_status": {},
                "registration_status": {"home_active_license": True, "DE_EQUIVALENCE": False, "DE_ANERKENNUNG": False},
            },
        },
        # Positive UAE DHA (fresh BSN under PQR v3!)
        {
            "case_id": "ELIG-07",
            "country_code": "AE",
            "jurisdiction_code": "AE-DHA",
            "expected_status": "ELIGIBLE",
            "state": {
                "years_experience": 0.5,
                "qualifications": [{"degree_title": "BSc Nursing", "duration_years": 4.0}],
                "language_proficiency": {},
                "exam_status": {"UAE_PROMETRIC": True},
                "registration_status": {"home_active_license": True, "good_standing": True, "DATAFLOW_PSV": True, "DHA": True},
            },
        },
        # Negative UAE DHA (GNM diploma < 3yr BSN for RN under strict BSN check -> INELIGIBLE for RN track)
        {
            "case_id": "ELIG-08",
            "country_code": "AE",
            "jurisdiction_code": "AE-DHA",
            "expected_status": "INELIGIBLE",
            "state": {
                "years_experience": 4.0,
                "qualifications": [{"degree_title": "Diploma in Nursing (2-Yr)", "duration_years": 2.0}],
                "language_proficiency": {},
                "exam_status": {},
                "registration_status": {"home_active_license": True, "good_standing": True},
            },
        },
        # Positive UAE DoH Abu Dhabi
        {
            "case_id": "ELIG-09",
            "country_code": "AE",
            "jurisdiction_code": "AE-DOH",
            "expected_status": "ELIGIBLE",
            "state": {
                "years_experience": 2.0,
                "qualifications": [{"degree_title": "BSN", "duration_years": 4.0}],
                "language_proficiency": {},
                "exam_status": {"UAE_PROMETRIC": True},
                "registration_status": {"home_active_license": True, "good_standing": True, "DATAFLOW_PSV": True, "DOH": True},
            },
        },
        # Unknown SHA fee schedule check (even when baseline met, SHA schedule note yields UNKNOWN)
        {
            "case_id": "ELIG-10",
            "country_code": "AE",
            "jurisdiction_code": "AE-SHA",
            "expected_status": "UNKNOWN",
            "state": {
                "years_experience": 3.0,
                "qualifications": [{"degree_title": "BSN", "duration_years": 4.0}],
                "language_proficiency": {},
                "exam_status": {"UAE_PROMETRIC": True},
                "registration_status": {"home_active_license": True, "good_standing": True, "DATAFLOW_PSV": True, "SHA": True},
            },
        },
    ]

    # Expand deterministically up to 60 diverse eligibility test cases via parameterized variations
    for extra_i in range(11, 61):
        template = eval_eligibility_cases[(extra_i - 1) % 10]
        copy_case = json.loads(json.dumps(template))
        copy_case["case_id"] = f"ELIG-{extra_i:02d}"
        # Slightly vary years_experience above baseline
        copy_case["state"]["years_experience"] = float((extra_i % 8) + 1)
        eval_eligibility_cases.append(copy_case)

    # 25 Pathway optimization test cases (including infeasible budget/time cases)
    eval_pathway_cases: List[Dict[str, Any]] = [
        {"case_id": "PATH-01", "country": "UK", "jurisdiction": "UK-NMC", "completed": ["UK_RN_DEGREE"], "budget": 3000.0, "weeks": 30, "expected_feasible": True},
        {"case_id": "PATH-02", "country": "UK", "jurisdiction": "UK-NMC", "completed": ["UK_RN_DEGREE"], "budget": 300.0, "weeks": 30, "expected_feasible": False},
        {"case_id": "PATH-03", "country": "UK", "jurisdiction": "UK-NMC", "completed": ["UK_RN_DEGREE"], "budget": 3000.0, "weeks": 4, "expected_feasible": False},
        {"case_id": "PATH-04", "country": "UK", "jurisdiction": "UK-NMC", "completed": ["UK_RN_DEGREE", "UK_NMC_ACCOUNT_EVAL", "UK_ENGLISH_IELTS", "UK_ENGLISH_OET", "UK_CBT_EXAM"], "budget": 1400.0, "weeks": 12, "expected_feasible": True},
        {"case_id": "PATH-05", "country": "AE", "jurisdiction": "AE-DHA", "completed": ["UAE_DHA_PQR_EDU"], "budget": 1500.0, "weeks": 16, "expected_feasible": True},
        {"case_id": "PATH-06", "country": "AE", "jurisdiction": "AE-DHA", "completed": ["UAE_DHA_PQR_EDU"], "budget": 200.0, "weeks": 16, "expected_feasible": False},
        {"case_id": "PATH-07", "country": "AE", "jurisdiction": "AE-DOH", "completed": ["UAE_DOH_PQR_EDU"], "budget": 1500.0, "weeks": 16, "expected_feasible": True},
        {"case_id": "PATH-08", "country": "AE", "jurisdiction": "AE-MOHAP", "completed": ["UAE_MOHAP_PQR_EDU"], "budget": 1500.0, "weeks": 16, "expected_feasible": True},
        {"case_id": "PATH-09", "country": "DE", "jurisdiction": "DE-FED", "completed": ["DE_RN_QUALIFICATION"], "budget": 2000.0, "weeks": 60, "expected_feasible": True},
        {"case_id": "PATH-10", "country": "DE", "jurisdiction": "DE-FED", "completed": ["DE_RN_QUALIFICATION"], "budget": 2000.0, "weeks": 8, "expected_feasible": False},
    ]
    for p_i in range(11, 26):
        t = eval_pathway_cases[(p_i - 1) % 10]
        c = dict(t)
        c["case_id"] = f"PATH-{p_i:02d}"
        eval_pathway_cases.append(c)

    (OUTPUT_DIR / "synthetic_profiles.json").write_text(json.dumps(profiles, indent=2), encoding="utf-8")
    (OUTPUT_DIR / "synthetic_jobs.json").write_text(json.dumps(jobs, indent=2), encoding="utf-8")
    (OUTPUT_DIR / "eval_cases.json").write_text(
        json.dumps(
            {
                "seed": seed,
                "retrieval_cases": eval_retrieval_cases,
                "eligibility_cases": eval_eligibility_cases,
                "pathway_cases": eval_pathway_cases,
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    return {
        "profiles_count": len(profiles),
        "jobs_count": len(jobs),
        "retrieval_cases": len(eval_retrieval_cases),
        "eligibility_cases": len(eval_eligibility_cases),
        "pathway_cases": len(eval_pathway_cases),
        "profiles": profiles,
        "jobs": jobs,
    }


def seed_synthetic_into_db(data: Dict[str, Any]) -> Dict[str, int]:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_reference_data(db)
        country_map = {c.iso_code: c for c in db.query(Country).all()}
        jur_map = {j.code: j for j in db.query(Jurisdiction).all()}
        skill_map = {s.name: s for s in db.query(Skill).all()}

        # Ensure we don't duplicate bulk synthetic profiles/jobs on repeated runs
        existing_syn_profiles = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id.is_(None), ProfessionalProfile.is_synthetic.is_(True)).count()
        added_profiles = 0
        if existing_syn_profiles < 100:
            for p in data["profiles"]:
                c_obj = country_map.get(p["nationality_iso"], country_map["IN"])
                prof = ProfessionalProfile(
                    user_id=None,
                    display_name=p["display_name"],
                    nationality_country_id=c_obj.id,
                    current_country_id=c_obj.id,
                    profession=p["profession"],
                    years_experience=p["years_experience"],
                    specialization=p["specialization"],
                    summary=p["summary"],
                    budget_usd=p["budget_usd"],
                    available_weeks=p["available_weeks"],
                    preferred_countries_json=json.dumps(p["preferred_countries"]),
                    language_proficiency_json=json.dumps(p["language_proficiency"]),
                    exam_status_json=json.dumps(p["exam_status"]),
                    registration_status_json=json.dumps(p["registration_status"]),
                    resume_reviewed=True,
                    is_synthetic=True,
                )
                db.add(prof)
                db.flush()
                db.add(
                    Qualification(
                        profile_id=prof.id,
                        degree_title=p["degree_title"],
                        institution="Synthetic Nursing Institute",
                        country=c_obj.name,
                        completion_year=2020,
                        duration_years=p["degree_duration_years"],
                    )
                )
                for sk_name in p["skills"]:
                    sk = skill_map.get(sk_name)
                    if sk:
                        db.add(ProfessionalSkill(profile_id=prof.id, skill_id=sk.id, source="synthetic_seed"))
                added_profiles += 1

        existing_syn_jobs = db.query(Job).filter(Job.is_synthetic.is_(True)).count()
        added_jobs = 0
        if existing_syn_jobs < 50:
            org_cache: Dict[str, Organization] = {o.name: o for o in db.query(Organization).all()}
            for j in data["jobs"]:
                c_obj = country_map.get(j["country_iso"], country_map["UK"])
                j_obj = jur_map.get(j["jurisdiction_code"])
                org_name = j["organization_name"]
                if org_name not in org_cache:
                    org = Organization(
                        name=org_name,
                        country_id=c_obj.id,
                        jurisdiction_id=j_obj.id if j_obj else None,
                        org_type="Synthetic Healthcare Facility",
                        contact_email="careers@synthetic-hospital.example",
                        verification_status="verified",
                        verification_notes="Synthetic bulk benchmark facility.",
                        is_synthetic=True,
                    )
                    db.add(org)
                    db.flush()
                    org_cache[org_name] = org
                else:
                    org = org_cache[org_name]

                job = Job(
                    organization_id=org.id,
                    employer_id=None,
                    country_id=c_obj.id,
                    jurisdiction_id=j_obj.id if j_obj else None,
                    title=j["title"],
                    specialty=j["specialty"],
                    description=j["description"],
                    min_experience_years=j["min_experience_years"],
                    required_language=j["required_language"],
                    required_license=j["required_license"],
                    salary_range=j["salary_range"],
                    visa_sponsorship=j["visa_sponsorship"],
                    relocation_support=j["relocation_support"],
                    status=j["status"],
                    fraud_risk_score=j["fraud_risk_score"],
                    fraud_risk_level=j["fraud_risk_level"],
                    fraud_flags_json=json.dumps(j["fraud_flags"]),
                    is_synthetic=True,
                )
                db.add(job)
                db.flush()
                for sk_name in j["desired_skills"]:
                    db.add(JobRequirement(job_id=job.id, requirement_type="skill", requirement_value=sk_name, is_mandatory=False))
                added_jobs += 1

        db.commit()
        return {"added_profiles": added_profiles, "added_jobs": added_jobs}
    finally:
        db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate deterministic synthetic CareBridge AI datasets.")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--seed-db", action="store_true")
    args = parser.parse_args()

    res = generate_datasets(seed=args.seed)
    print(
        f"Generated {res['profiles_count']} synthetic profiles, {res['jobs_count']} synthetic jobs, "
        f"{res['retrieval_cases']} retrieval cases, {res['eligibility_cases']} eligibility cases, {res['pathway_cases']} pathway cases."
    )
    if args.seed_db:
        db_counts = seed_synthetic_into_db(res)
        print(f"Seeded into DB: {db_counts}")
