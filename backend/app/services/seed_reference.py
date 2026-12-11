import json
from typing import Dict, List, Tuple

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models import (
    Application,
    ApplicationHistory,
    CareerDigitalTwin,
    Certification,
    Country,
    Employer,
    EthicalRecruitmentRule,
    Experience,
    FraudRiskIndicator,
    Job,
    JobRequirement,
    Jurisdiction,
    Organization,
    ProfessionalProfile,
    ProfessionalSkill,
    Qualification,
    RegulatoryAuthority,
    RegulatoryRequirement,
    RequirementSource,
    Role,
    Skill,
    User,
)

REVIEW_DATE = "2026-12-10"
WHO_SAFEGUARD_URL = "https://www.who.int/news-room/questions-and-answers/item/who-health-workforce-support-and-safeguards-list"
WHO_SAFEGUARD_2023_URL = "https://www.who.int/publications/i/item/9789240069787"
WHO_CODE_URL = "https://www.who.int/teams/health-workforce/migration"
WORLDBANK_URL = "https://data.worldbank.org/indicator/SH.MED.NUMW.P3"

# WHO 2026 Health Workforce Support and Safeguards List update (36 countries meeting 2026 thresholds)
WHO_SAFEGUARD_2026_ISOS = {
    # WHO African Region (27)
    "AO", "BJ", "BF", "BI", "CM", "CF", "TD", "CD", "GQ", "ER", "ET", "GA",
    "GN", "GW", "LR", "MG", "ML", "MR", "MZ", "NE", "NG", "RW", "SN", "SL",
    "SS", "TZ", "TG",
    # WHO Eastern Mediterranean Region (5)
    "AF", "DJ", "SO", "SD", "YE",
    # WHO Western Pacific Region (2)
    "PG", "SB",
    # WHO Region of the Americas (1)
    "HT",
    # WHO South-East Asia Region (1)
    "TL",
}

NMC_OVERSEAS_URL = "https://www.nmc.org.uk/registration/joining-the-register/register-nurse-midwife/trained-outside-uk/"
NMC_FEES_URL = "https://www.nmc.org.uk/registration/joining-the-register/register-nurse-midwife/trained-outside-uk/fees/"
NMC_ENGLISH_URL = "https://www.nmc.org.uk/registration/joining-the-register/english-language-requirements/"
DE_ANERKENNUNG_URL = "https://www.anerkennung-in-deutschland.de/html/en/2688.php"
DE_NURSING_URL = "https://www.anerkennung-in-deutschland.de/html/en/pro/healthcare-nursing-professions.php"
UAE_DHA_URL = "https://www.dha.gov.ae/en"
UAE_DOH_URL = "https://www.doh.gov.ae/en"
UAE_MOHAP_URL = "https://mohap.gov.ae/en"
UAE_DATAFLOW_URL = "https://www.dataflowgroup.com/verification-services/healthcare/"

# Complete 55 countries from the WHO Health Workforce Support and Safeguards List 2023
# Criteria: health workforce density < 49 per 10,000 AND UHC service coverage index < 55
WHO_SAFEGUARD_2023: List[Tuple[str, str, str]] = [
    # African Region (37)
    ("AO", "Angola", "WHO African Region"),
    ("BJ", "Benin", "WHO African Region"),
    ("BF", "Burkina Faso", "WHO African Region"),
    ("BI", "Burundi", "WHO African Region"),
    ("CM", "Cameroon", "WHO African Region"),
    ("CF", "Central African Republic", "WHO African Region"),
    ("TD", "Chad", "WHO African Region"),
    ("KM", "Comoros", "WHO African Region"),
    ("CG", "Congo", "WHO African Region"),
    ("CI", "Cote d'Ivoire", "WHO African Region"),
    ("CD", "Democratic Republic of the Congo", "WHO African Region"),
    ("GQ", "Equatorial Guinea", "WHO African Region"),
    ("ER", "Eritrea", "WHO African Region"),
    ("ET", "Ethiopia", "WHO African Region"),
    ("GA", "Gabon", "WHO African Region"),
    ("GM", "Gambia", "WHO African Region"),
    ("GH", "Ghana", "WHO African Region"),
    ("GN", "Guinea", "WHO African Region"),
    ("GW", "Guinea-Bissau", "WHO African Region"),
    ("LS", "Lesotho", "WHO African Region"),
    ("LR", "Liberia", "WHO African Region"),
    ("MG", "Madagascar", "WHO African Region"),
    ("MW", "Malawi", "WHO African Region"),
    ("ML", "Mali", "WHO African Region"),
    ("MR", "Mauritania", "WHO African Region"),
    ("MZ", "Mozambique", "WHO African Region"),
    ("NE", "Niger", "WHO African Region"),
    ("NG", "Nigeria", "WHO African Region"),
    ("RW", "Rwanda", "WHO African Region"),
    ("SN", "Senegal", "WHO African Region"),
    ("SL", "Sierra Leone", "WHO African Region"),
    ("SS", "South Sudan", "WHO African Region"),
    ("TG", "Togo", "WHO African Region"),
    ("UG", "Uganda", "WHO African Region"),
    ("TZ", "United Republic of Tanzania", "WHO African Region"),
    ("ZM", "Zambia", "WHO African Region"),
    ("ZW", "Zimbabwe", "WHO African Region"),
    # Eastern Mediterranean Region (6)
    ("AF", "Afghanistan", "WHO Eastern Mediterranean Region"),
    ("DJ", "Djibouti", "WHO Eastern Mediterranean Region"),
    ("PK", "Pakistan", "WHO Eastern Mediterranean Region"),
    ("SO", "Somalia", "WHO Eastern Mediterranean Region"),
    ("SD", "Sudan", "WHO Eastern Mediterranean Region"),
    ("YE", "Yemen", "WHO Eastern Mediterranean Region"),
    # South-East Asia Region (3)
    ("BD", "Bangladesh", "WHO South-East Asia Region"),
    ("NP", "Nepal", "WHO South-East Asia Region"),
    ("TL", "Timor-Leste", "WHO South-East Asia Region"),
    # Western Pacific Region (8)
    ("KI", "Kiribati", "WHO Western Pacific Region"),
    ("LA", "Lao People's Democratic Republic", "WHO Western Pacific Region"),
    ("FM", "Micronesia (Federated States of)", "WHO Western Pacific Region"),
    ("PG", "Papua New Guinea", "WHO Western Pacific Region"),
    ("WS", "Samoa", "WHO Western Pacific Region"),
    ("SB", "Solomon Islands", "WHO Western Pacific Region"),
    ("TV", "Tuvalu", "WHO Western Pacific Region"),
    ("VU", "Vanuatu", "WHO Western Pacific Region"),
    # Region of the Americas (1)
    ("HT", "Haiti", "WHO Region of the Americas"),
]

NON_SAFEGUARD_COUNTRIES: List[Tuple[str, str, str, float | None, float | None]] = [
    ("UK", "United Kingdom", "WHO European Region", 92.0, 88.0),
    ("DE", "Germany", "WHO European Region", 121.0, 86.0),
    ("AE", "United Arab Emirates", "WHO Eastern Mediterranean Region", 63.0, 82.0),
    ("IN", "India", "WHO South-East Asia Region", 21.0, 63.0),
    ("PH", "Philippines", "WHO Western Pacific Region", 54.0, 58.0),
    ("IE", "Ireland", "WHO European Region", 145.0, 83.0),
    ("SG", "Singapore", "WHO Western Pacific Region", 75.0, 89.0),
    ("EG", "Egypt", "WHO Eastern Mediterranean Region", 24.0, 70.0),
    ("JO", "Jordan", "WHO Eastern Mediterranean Region", 35.0, 65.0),
    ("US", "United States", "WHO Region of the Americas", 125.0, 86.0),
    ("CA", "Canada", "WHO Region of the Americas", 104.0, 91.0),
    ("AU", "Australia", "WHO Western Pacific Region", 131.0, 87.0),
]

SKILLS_CATALOG: List[Tuple[str, str]] = [
    ("Critical Care & ICU Monitoring", "Clinical"),
    ("Mechanical Ventilation Management", "Clinical"),
    ("Emergency & Triage Assessment", "Clinical"),
    ("Medication Administration & IV Therapy", "Clinical"),
    ("Infection Prevention & Control", "Clinical"),
    ("Wound Care & Dressing", "Clinical"),
    ("Cardiac Telemetry & ECG Interpretation", "Clinical"),
    ("Perioperative & Surgical Assistance", "Clinical"),
    ("Pediatric & Neonatal Care", "Specialty"),
    ("Geriatric & Long-Term Care", "Specialty"),
    ("Maternal & Obstetric Nursing", "Specialty"),
    ("Oncology & Infusion Therapy", "Specialty"),
    ("Renal Dialysis Nursing", "Specialty"),
    ("Mental Health & Psychiatric Care", "Specialty"),
    ("Electronic Health Records (EHR)", "Digital"),
    ("Clinical Documentation & Handover (SBAR)", "Communication"),
    ("Patient & Family Education", "Communication"),
    ("Basic Life Support (BLS)", "Certification"),
    ("Advanced Cardiac Life Support (ACLS)", "Certification"),
    ("Pediatric Advanced Life Support (PALS)", "Certification"),
    ("Sepsis Recognition & Escalation", "Clinical"),
    ("Arterial Blood Gas (ABG) Analysis", "Clinical"),
    ("Central Line & PICC Care", "Clinical"),
    ("Quality Improvement & Patient Safety", "Governance"),
]

FRAUD_INDICATORS = [
    (
        "UPFRONT_FEE",
        "Request for Upfront Candidate Fee",
        "Listing or recruiter mentions candidate processing fees, visa deposits, or upfront registration payments.",
        0.45,
        "upfront fee|processing fee|pay deposit|registration deposit|wire transfer|western union",
    ),
    (
        "UNVERIFIED_ORG",
        "Unverified Recruiting Organization",
        "Employer organization has not yet completed CareBridge AI verification review.",
        0.20,
        "verification_status != verified",
    ),
    (
        "PERSONAL_EMAIL_DOMAIN",
        "Free / Non-Institutional Contact Email",
        "Contact email uses a generic consumer mail provider instead of an institutional domain.",
        0.20,
        "@gmail.com|@yahoo.com|@hotmail.com|@outlook.com",
    ),
    (
        "UNREALISTIC_GUARANTEE",
        "Unrealistic Licensing or Visa Guarantee",
        "Job text guarantees instant regulatory registration, guaranteed visa approval, or exam exemption without authority review.",
        0.30,
        "guaranteed visa|100% guaranteed|no exam required|instant license|bypass nmc|bypass dataflow",
    ),
    (
        "INCONSISTENT_JURISDICTION",
        "Missing or Ambiguous Licensing Authority",
        "Listing lacks clear regulatory licensing specification or uses inconsistent country/salary claims.",
        0.15,
        "missing_license_or_contradiction",
    ),
]


def seed_reference_data(db: Session) -> Dict[str, int]:
    """Idempotently seed roles, countries, authorities, regulatory requirements, skills, and curated demo entities."""
    counts: Dict[str, int] = {"roles": 0, "countries": 0, "requirements": 0, "skills": 0, "demo_users": 0}

    # 1. Roles
    role_map: Dict[str, Role] = {}
    for r_name, r_desc in [
        ("candidate", "Healthcare Professional seeking global opportunities and pathway simulation"),
        ("employer", "Healthcare Employer or Recruiter managing vacancies and ethical screening"),
        ("admin", "Platform Administrator managing verification, regulatory knowledge, and evaluation"),
    ]:
        role = db.query(Role).filter(Role.name == r_name).first()
        if not role:
            role = Role(name=r_name, description=r_desc)
            db.add(role)
            db.flush()
            counts["roles"] += 1
        role_map[r_name] = role

    # 2. Countries (WHO 2026 Active Safeguard List + Historical 2023 List + Core Destinations/Sources)
    country_map: Dict[str, Country] = {}
    for iso, name, region in WHO_SAFEGUARD_2023:
        in_2026 = iso in WHO_SAFEGUARD_2026_ISOS
        c = db.query(Country).filter(Country.iso_code == iso).first()
        if not c:
            c = Country(
                iso_code=iso,
                name=name,
                who_safeguard_listed=in_2026,
                who_safeguard_2023=True,
                who_safeguard_2026=in_2026,
                who_region=region,
                workforce_density_per_10k=18.0,  # Representative threshold context (<49 per 10k)
                uhc_index=44.0,  # Representative threshold context (<55 UHC index)
                data_source_url=WHO_SAFEGUARD_URL,
                workforce_source_label="WHO Safeguards Reference (2023/2026)",
                review_date=REVIEW_DATE,
            )
            db.add(c)
            db.flush()
            counts["countries"] += 1
        else:
            # Synchronize WHO 2026 update cleanly while preserving historical 2023 flag
            c.who_safeguard_2023 = True
            c.who_safeguard_2026 = in_2026
            c.who_safeguard_listed = in_2026
            if not c.workforce_source_label:
                c.workforce_source_label = "WHO Safeguards Reference (2023/2026)"
            c.review_date = REVIEW_DATE
        country_map[iso] = c

    for iso, name, region, density, uhc in NON_SAFEGUARD_COUNTRIES:
        c = db.query(Country).filter(Country.iso_code == iso).first()
        if not c:
            c = Country(
                iso_code=iso,
                name=name,
                who_safeguard_listed=False,
                who_safeguard_2023=False,
                who_safeguard_2026=False,
                who_region=region,
                workforce_density_per_10k=density,
                uhc_index=uhc,
                data_source_url=WORLDBANK_URL,
                workforce_source_label="World Bank / WHO NHWA Benchmark",
                review_date=REVIEW_DATE,
            )
            db.add(c)
            db.flush()
            counts["countries"] += 1
        country_map[iso] = c

    # 3. Jurisdictions & Regulatory Authorities
    def ensure_jurisdiction(country_iso: str, code: str, name: str) -> Jurisdiction:
        country = country_map[country_iso]
        j = db.query(Jurisdiction).filter(Jurisdiction.country_id == country.id, Jurisdiction.code == code).first()
        if not j:
            j = Jurisdiction(country_id=country.id, code=code, name=name)
            db.add(j)
            db.flush()
        return j

    def ensure_authority(jurisdiction: Jurisdiction, code: str, name: str, url: str) -> RegulatoryAuthority:
        a = db.query(RegulatoryAuthority).filter(RegulatoryAuthority.code == code).first()
        if not a:
            a = RegulatoryAuthority(jurisdiction_id=jurisdiction.id, code=code, name=name, official_url=url)
            db.add(a)
            db.flush()
        return a

    j_uk = ensure_jurisdiction("UK", "UK-NMC", "United Kingdom (All Nations)")
    a_nmc = ensure_authority(j_uk, "NMC", "Nursing and Midwifery Council (UK)", NMC_OVERSEAS_URL)

    j_de = ensure_jurisdiction("DE", "DE-FED", "Germany (Federal Framework / State Competent Authorities)")
    a_de = ensure_authority(j_de, "DE-ANERKENNUNG", "State Recognition Authorities (via Anerkennung in Deutschland)", DE_ANERKENNUNG_URL)

    j_dha = ensure_jurisdiction("AE", "AE-DHA", "UAE — Emirate of Dubai")
    a_dha = ensure_authority(j_dha, "DHA", "Dubai Health Authority (DHA)", UAE_DHA_URL)

    j_doh = ensure_jurisdiction("AE", "AE-DOH", "UAE — Emirate of Abu Dhabi & Al Ain")
    a_doh = ensure_authority(j_doh, "DOH", "Department of Health — Abu Dhabi (DoH)", UAE_DOH_URL)

    j_mohap = ensure_jurisdiction("AE", "AE-MOHAP", "UAE — Northern Emirates (Ajman, RAK, Fujairah, UAQ)")
    a_mohap = ensure_authority(j_mohap, "MOHAP", "Ministry of Health and Prevention (MOHAP)", UAE_MOHAP_URL)

    j_sha = ensure_jurisdiction("AE", "AE-SHA", "UAE — Emirate of Sharjah")
    a_sha = ensure_authority(j_sha, "SHA", "Sharjah Health Authority (SHA)", UAE_DHA_URL)

    # 4. Official Regulatory Requirements (Knowledge Graph Nodes)
    req_defs = [
        # --- UNITED KINGDOM (NMC) ---
        {
            "code": "UK_RN_DEGREE",
            "authority": a_nmc,
            "category": "qualification",
            "title": "Recognized Nursing Qualification & Home License",
            "description": "Completed nursing qualification leading to registration as a general nurse plus valid home-country registration.",
            "prereqs": [],
            "alt": None,
            "official_fee": "Included in initial evaluation",
            "cost_usd": 0.0,
            "weeks": 1,
            "status": "verified",
            "url": NMC_OVERSEAS_URL,
            "notes": "Verified baseline prerequisite before NMC application evaluation.",
        },
        {
            "code": "UK_NMC_ACCOUNT_EVAL",
            "authority": a_nmc,
            "category": "documentation",
            "title": "NMC Online Eligibility Evaluation & Supporting Docs",
            "description": "Submit degree certificate, academic transcripts, active license, passport, and Certificate of Good Standing via NMC portal.",
            "prereqs": ["UK_RN_DEGREE"],
            "alt": None,
            "official_fee": "£167 (NMC Evaluation Fee)",
            "cost_usd": 215.0,
            "weeks": 4,
            "status": "verified",
            "url": NMC_FEES_URL,
            "notes": "Official NMC fee £167 converted illustratively to USD (~$215); non-refundable.",
        },
        {
            "code": "UK_ENGLISH_IELTS",
            "authority": a_nmc,
            "category": "language",
            "title": "English Language — IELTS Academic (7.0 Overall, 6.5 Writing)",
            "description": "IELTS Academic min 7.0 in Reading, Listening, Speaking and 6.5 in Writing (combinable across 2 sittings in 12 months).",
            "prereqs": ["UK_RN_DEGREE"],
            "alt": "UK_ENGLISH",
            "official_fee": "Test provider fee (~£195–£220)",
            "cost_usd": 260.0,
            "weeks": 8,
            "status": "verified",
            "url": NMC_ENGLISH_URL,
            "notes": "Alternative to OET; preparation time varies with baseline English proficiency.",
        },
        {
            "code": "UK_ENGLISH_OET",
            "authority": a_nmc,
            "category": "language",
            "title": "English Language — OET Nursing (Grade B, Writing C+)",
            "description": "OET min Grade B in Reading, Listening, Speaking and C+ in Writing (combinable across 2 sittings in 12 months).",
            "prereqs": ["UK_RN_DEGREE"],
            "alt": "UK_ENGLISH",
            "official_fee": "Test provider fee (~AUD 587 / ~£305)",
            "cost_usd": 390.0,
            "weeks": 8,
            "status": "verified",
            "url": NMC_ENGLISH_URL,
            "notes": "Healthcare-focused alternative to IELTS Academic.",
        },
        {
            "code": "UK_CBT_EXAM",
            "authority": a_nmc,
            "category": "examination",
            "title": "NMC Test of Competence Part 1 — CBT (Pearson VUE)",
            "description": "Computer-Based Test with Part A (Numeracy) and Part B (Clinical); taken globally at Pearson VUE centers.",
            "prereqs": ["UK_NMC_ACCOUNT_EVAL"],
            "alt": None,
            "official_fee": "£83 (First sitting)",
            "cost_usd": 110.0,
            "weeks": 4,
            "status": "verified",
            "url": NMC_FEES_URL,
            "notes": "Official NMC CBT fee £83; resit fees £50-£83 depending on parts retaken.",
        },
        {
            "code": "UK_OSCE_EXAM",
            "authority": a_nmc,
            "category": "examination",
            "title": "NMC Test of Competence Part 2 — OSCE (In-UK 10 Stations)",
            "description": "10-station practical clinical examination conducted at approved UK test centers, with in-person original document ID check.",
            "prereqs": ["UK_CBT_EXAM", "UK_ENGLISH_IELTS|UK_ENGLISH_OET"],
            "alt": None,
            "official_fee": "£794 (Full sitting)",
            "cost_usd": 1020.0,
            "weeks": 6,
            "status": "verified",
            "url": NMC_FEES_URL,
            "notes": "Must be taken in the UK; NHS/UK employers frequently sponsor relocation and OSCE prep.",
        },
        {
            "code": "UK_NMC_PIN_FINAL",
            "authority": a_nmc,
            "category": "registration",
            "title": "NMC Final Registration & PIN Issuance",
            "description": "Clear health/character declarations, police clearance, and pay final NMC registration fee to receive active PIN.",
            "prereqs": ["UK_OSCE_EXAM"],
            "alt": None,
            "official_fee": "£182 (Registration Fee)",
            "cost_usd": 235.0,
            "weeks": 2,
            "status": "verified",
            "url": NMC_FEES_URL,
            "notes": "Grants legal authority to practice as a Registered Nurse in the UK.",
        },
        # --- GERMANY (ANERKENNUNG / STATE AUTHORITIES) ---
        {
            "code": "DE_RN_QUALIFICATION",
            "authority": a_de,
            "category": "qualification",
            "title": "Foreign Nursing Qualification & Good Standing",
            "description": "Verified nursing diploma/degree, transcripts, curriculum hours, and clean police/conduct & medical fitness certificates.",
            "prereqs": [],
            "alt": None,
            "official_fee": "Varies by origin & translation needs",
            "cost_usd": 180.0,
            "weeks": 3,
            "status": "verified",
            "url": DE_ANERKENNUNG_URL,
            "notes": "Official translations and apostille/notarization costs vary by applicant location.",
        },
        {
            "code": "DE_GERMAN_B2",
            "authority": a_de,
            "category": "language",
            "title": "German Language Proficiency — CEFR B2 (+ Pflege / FSP)",
            "description": "Mandatory CEFR B2 German (Goethe/telc/ÖSD) and, in most states, nursing-specific Fachsprachenprüfung (FSP).",
            "prereqs": ["DE_RN_QUALIFICATION"],
            "alt": None,
            "official_fee": "State & exam-provider dependent",
            "cost_usd": None,
            "weeks": 24,
            "status": "conditional",
            "url": DE_NURSING_URL,
            "notes": "Exact exam/course fees vary by Bundesland and provider; estimated duration (~24 weeks) assumes starting below B1.",
        },
        {
            "code": "DE_EQUIVALENCE_ASSESSMENT",
            "authority": a_de,
            "category": "documentation",
            "title": "State Equivalence Review (Anerkennungsverfahren)",
            "description": "Regional state authority (Regierungspräsidium/Landesamt) compares foreign training against German Pflegefachkraft curriculum.",
            "prereqs": ["DE_RN_QUALIFICATION"],
            "alt": None,
            "official_fee": "State-dependent administrative fee (~€100–€600; exact varies)",
            "cost_usd": None,
            "weeks": 12,
            "status": "conditional",
            "url": DE_ANERKENNUNG_URL,
            "notes": "Unknown universal fee because each of the 16 federal states sets its own fee schedule.",
        },
        {
            "code": "DE_ADAPTATION_COURSE",
            "authority": a_de,
            "category": "examination",
            "title": "Adaptation Course (Anpassungslehrgang) — Deficit Closure",
            "description": "Supervised clinical & theoretical adaptation period when the state authority issues a Defizitbescheid.",
            "prereqs": ["DE_EQUIVALENCE_ASSESSMENT", "DE_GERMAN_B2"],
            "alt": "DE_DEFICIT_CLOSURE",
            "official_fee": "State & hospital program dependent",
            "cost_usd": None,
            "weeks": 20,
            "status": "conditional",
            "url": DE_NURSING_URL,
            "notes": "Often salaried/sponsored under recognition partnership; duration depends on Defizitbescheid scope.",
        },
        {
            "code": "DE_KENNTNISPRUEFUNG",
            "authority": a_de,
            "category": "examination",
            "title": "Knowledge Examination (Kenntnisprüfung) — Deficit Closure",
            "description": "Oral and practical state equivalency exam as an alternative to the multi-month adaptation course.",
            "prereqs": ["DE_EQUIVALENCE_ASSESSMENT", "DE_GERMAN_B2"],
            "alt": "DE_DEFICIT_CLOSURE",
            "official_fee": "State-dependent exam fee (varies by Bundesland)",
            "cost_usd": None,
            "weeks": 8,
            "status": "conditional",
            "url": DE_NURSING_URL,
            "notes": "Faster route when theoretical clinical readiness is high; exact exam fee varies by state.",
        },
        {
            "code": "DE_FULL_RECOGNITION",
            "authority": a_de,
            "category": "registration",
            "title": "Full State Authorization (Berufserlaubnis / Pflegefachkraft)",
            "description": "Formal authorization to use the protected nursing title and practice independently in the target German federal state.",
            "prereqs": ["DE_ADAPTATION_COURSE|DE_KENNTNISPRUEFUNG"],
            "alt": None,
            "official_fee": "State issuance fee (varies by Bundesland)",
            "cost_usd": None,
            "weeks": 3,
            "status": "verified",
            "url": DE_ANERKENNUNG_URL,
            "notes": "Requires verified B2/FSP language, medical fitness, conduct clearance, and equivalence completion.",
        },
        # --- UAE — DUBAI (DHA) ---
        {
            "code": "UAE_DHA_PQR_EDU",
            "authority": a_dha,
            "category": "qualification",
            "title": "DHA PQR Qualification & Active License (BSN >= 3 yrs + CGS)",
            "description": "Recognized BSN (>=3 yrs full-time under Unified PQR v3), valid home-country license, Certificate of Good Standing, no >2–3 yr gap.",
            "prereqs": [],
            "alt": None,
            "official_fee": "Included in portal filing",
            "cost_usd": 0.0,
            "weeks": 1,
            "status": "verified",
            "url": UAE_DHA_URL,
            "notes": "Unified PQR v3 waived mandatory 2-year post-grad experience for eligible BSN graduates, though employers may specify experience.",
        },
        {
            "code": "UAE_DHA_DATAFLOW",
            "authority": a_dha,
            "category": "documentation",
            "title": "DHA Sheryan Account & DataFlow Primary Source Verification",
            "description": "Primary Source Verification (PSV) of degree, transcripts, active nursing license, CGS, and experience via DataFlow Group.",
            "prereqs": ["UAE_DHA_PQR_EDU"],
            "alt": None,
            "official_fee": "Sheryan & DataFlow PSV package (~AED 1,200–1,600)",
            "cost_usd": 380.0,
            "weeks": 5,
            "status": "verified",
            "url": UAE_DATAFLOW_URL,
            "notes": "Same-state registration/experience consistency rule strictly checked during PSV.",
        },
        {
            "code": "UAE_DHA_PROMETRIC",
            "authority": a_dha,
            "category": "examination",
            "title": "DHA Prometric CBT Licensing Exam",
            "description": "Computer-based nursing licensing exam via Prometric (up to 3 attempts permitted under PQR rules).",
            "prereqs": ["UAE_DHA_DATAFLOW"],
            "alt": None,
            "official_fee": "Prometric & evaluation fees (~AED 900–1,100)",
            "cost_usd": 280.0,
            "weeks": 4,
            "status": "verified",
            "url": UAE_DHA_URL,
            "notes": "Exemptions may apply for recognized international licenses; otherwise Prometric CBT is mandatory.",
        },
        {
            "code": "UAE_DHA_ELIGIBILITY",
            "authority": a_dha,
            "category": "registration",
            "title": "DHA Eligibility Letter & Facility License Activation",
            "description": "Receive DHA Eligibility Letter (valid 1 year) and convert to active DHA RN license upon facility employment.",
            "prereqs": ["UAE_DHA_PROMETRIC"],
            "alt": None,
            "official_fee": "Activation fee via hiring facility / Sheryan",
            "cost_usd": 300.0,
            "weeks": 2,
            "status": "verified",
            "url": UAE_DHA_URL,
            "notes": "Valid exclusively for Dubai facilities regulated by DHA.",
        },
        # --- UAE — ABU DHABI (DOH) ---
        {
            "code": "UAE_DOH_PQR_EDU",
            "authority": a_doh,
            "category": "qualification",
            "title": "DoH Abu Dhabi PQR Qualification & Active License",
            "description": "Unified PQR v3 BSN education, valid home-country RN license, Certificate of Good Standing, and practice-gap check.",
            "prereqs": [],
            "alt": None,
            "official_fee": "Included in TAMM/DoH evaluation",
            "cost_usd": 0.0,
            "weeks": 1,
            "status": "verified",
            "url": UAE_DOH_URL,
            "notes": "DoH Abu Dhabi requires TAMM/DataFlow integration.",
        },
        {
            "code": "UAE_DOH_DATAFLOW",
            "authority": a_doh,
            "category": "documentation",
            "title": "DoH / TAMM Credentialing & DataFlow PSV",
            "description": "Primary Source Verification submitted through DoH/TAMM portal for Abu Dhabi & Al Ain licensure.",
            "prereqs": ["UAE_DOH_PQR_EDU"],
            "alt": None,
            "official_fee": "DataFlow + DoH application fees (~AED 1,300–1,700)",
            "cost_usd": 410.0,
            "weeks": 5,
            "status": "verified",
            "url": UAE_DOH_URL,
            "notes": "Processing time varies depending on issuing university/council response speed.",
        },
        {
            "code": "UAE_DOH_EXAM",
            "authority": a_doh,
            "category": "examination",
            "title": "DoH Nursing Licensing Assessment (Pearson VUE / Prometric)",
            "description": "Competency examination for Abu Dhabi RN eligibility unless exempted under PQR reciprocity.",
            "prereqs": ["UAE_DOH_DATAFLOW"],
            "alt": None,
            "official_fee": "Exam fee (~AED 1,000)",
            "cost_usd": 275.0,
            "weeks": 4,
            "status": "verified",
            "url": UAE_DOH_URL,
            "notes": "Distinct exam clearance from Dubai DHA unless transferred after issuance.",
        },
        {
            "code": "UAE_DOH_LICENSE",
            "authority": a_doh,
            "category": "registration",
            "title": "DoH Abu Dhabi Eligibility & Active RN License",
            "description": "DoH eligibility issuance followed by Abu Dhabi facility activation.",
            "prereqs": ["UAE_DOH_EXAM"],
            "alt": None,
            "official_fee": "License issuance fee (~AED 1,000)",
            "cost_usd": 275.0,
            "weeks": 2,
            "status": "verified",
            "url": UAE_DOH_URL,
            "notes": "Required for Abu Dhabi and Al Ain healthcare facilities.",
        },
        # --- UAE — NORTHERN EMIRATES (MOHAP) ---
        {
            "code": "UAE_MOHAP_PQR_EDU",
            "authority": a_mohap,
            "category": "qualification",
            "title": "MOHAP Unified PQR Qualification & Good Standing",
            "description": "BSN/recognized nursing qualification, active license, CGS, and practice-continuity check for Northern Emirates.",
            "prereqs": [],
            "alt": None,
            "official_fee": "Included in Health Profile Evaluation",
            "cost_usd": 0.0,
            "weeks": 1,
            "status": "verified",
            "url": UAE_MOHAP_URL,
            "notes": "Covers Ajman, Ras Al Khaimah, Fujairah, Umm Al Quwain, and federal facilities.",
        },
        {
            "code": "UAE_MOHAP_DATAFLOW",
            "authority": a_mohap,
            "category": "documentation",
            "title": "MOHAP Evaluation & DataFlow PSV",
            "description": "Health Profile Evaluation routed to DataFlow Primary Source Verification.",
            "prereqs": ["UAE_MOHAP_PQR_EDU"],
            "alt": None,
            "official_fee": "Evaluation & DataFlow (~AED 1,200–1,500)",
            "cost_usd": 365.0,
            "weeks": 5,
            "status": "verified",
            "url": UAE_MOHAP_URL,
            "notes": "Document verification timeline depends on primary-source verification responses.",
        },
        {
            "code": "UAE_MOHAP_EXAM",
            "authority": a_mohap,
            "category": "examination",
            "title": "MOHAP Prometric Nursing Licensing Exam",
            "description": "Proctored Prometric examination for Northern Emirates RN licensure.",
            "prereqs": ["UAE_MOHAP_DATAFLOW"],
            "alt": None,
            "official_fee": "Exam fee (~AED 900–1,100)",
            "cost_usd": 275.0,
            "weeks": 4,
            "status": "verified",
            "url": UAE_MOHAP_URL,
            "notes": "Up to 3 exam attempts permitted under Unified PQR.",
        },
        {
            "code": "UAE_MOHAP_LICENSE",
            "authority": a_mohap,
            "category": "registration",
            "title": "MOHAP Eligibility & Active License",
            "description": "Issuance of MOHAP RN eligibility and facility activation in Northern Emirates.",
            "prereqs": ["UAE_MOHAP_EXAM"],
            "alt": None,
            "official_fee": "Issuance fee (~AED 1,000)",
            "cost_usd": 275.0,
            "weeks": 2,
            "status": "verified",
            "url": UAE_MOHAP_URL,
            "notes": "Distinct from DHA and DoH; reciprocity transfers follow Unified PQR rules.",
        },
        # --- UAE — SHARJAH (SHA) ---
        {
            "code": "UAE_SHA_LICENSE",
            "authority": a_sha,
            "category": "registration",
            "title": "Sharjah Health Authority (SHA) PQR Licensure",
            "description": "Licensure for Sharjah facilities participating in UAE Unified PQR v3 alongside DataFlow PSV and exam clearance.",
            "prereqs": ["UAE_MOHAP_DATAFLOW"],
            "alt": None,
            "official_fee": "Authority-specific fee schedule (awaiting direct public fee schedule URL)",
            "cost_usd": None,
            "weeks": None,
            "status": "unknown_awaiting_review",
            "url": UAE_DHA_URL,
            "notes": "Marked unknown_awaiting_review for exact standalone SHA fee/timeline table pending direct SHA schedule verification.",
        },
    ]

    for r in req_defs:
        existing = db.query(RegulatoryRequirement).filter(RegulatoryRequirement.code == r["code"]).first()
        if not existing:
            req = RegulatoryRequirement(
                code=r["code"],
                authority_id=r["authority"].id,
                profession="Registered Nurse",
                category=r["category"],
                title=r["title"],
                description=r["description"],
                prerequisite_codes_json=json.dumps(r["prereqs"]),
                alternative_group=r["alt"],
                is_mandatory=True,
                official_fee_display=r["official_fee"],
                estimated_cost_usd=r["cost_usd"],
                estimated_weeks=r["weeks"],
                status=r["status"],
                source_url=r["url"],
                review_date=REVIEW_DATE,
                uncertainty_notes=r["notes"],
            )
            db.add(req)
            db.flush()
            db.add(
                RequirementSource(
                    requirement_id=req.id,
                    title=r["title"],
                    url=r["url"],
                    authority_name=r["authority"].name,
                    review_date=REVIEW_DATE,
                )
            )
            counts["requirements"] += 1

    # 5. Ethical Recruitment Rules
    who_rule_title = "WHO Health Workforce Support & Safeguards List (2026: 36 Countries; 2023 Baseline: 55 Countries)"
    who_rule_guidance = (
        "Organizations must NOT conduct active international recruitment campaigns targeting the 36 countries "
        "on the current WHO Safeguards List (2026, adjusted from 55 countries in 2023; 19 countries including Ghana, "
        "Pakistan, Bangladesh, Nepal, Uganda, Zambia, and Zimbabwe exited in 2026) unless supported by an official "
        "government-to-government health workforce partnership. However, individual professionals retain their "
        "autonomous right to seek employment independently."
    )
    existing_who_rule = (
        db.query(EthicalRecruitmentRule)
        .filter(EthicalRecruitmentRule.rule_type == "WHO_SAFEGUARD_ACTIVE_RECRUITMENT")
        .first()
    )
    if existing_who_rule:
        existing_who_rule.title = who_rule_title
        existing_who_rule.guidance_text = who_rule_guidance
        existing_who_rule.source_url = WHO_SAFEGUARD_URL
        existing_who_rule.review_date = REVIEW_DATE
    else:
        db.add(
            EthicalRecruitmentRule(
                country_code="GLOBAL",
                rule_type="WHO_SAFEGUARD_ACTIVE_RECRUITMENT",
                severity="warning",
                title=who_rule_title,
                guidance_text=who_rule_guidance,
                source_url=WHO_SAFEGUARD_URL,
                review_date=REVIEW_DATE,
            )
        )

    default_other_rules = [
        EthicalRecruitmentRule(
            country_code="GLOBAL",
            rule_type="NON_DISCRIMINATION_SAFEGUARD",
            severity="critical",
            title="Non-Discrimination & Individual Mobility Principle",
            guidance_text=(
                "WHO safeguards apply to active recruitment practices by employers and agencies — NEVER to penalize, "
                "rank down, or auto-reject individual candidates based on nationality or country of origin."
            ),
            source_url=WHO_CODE_URL,
            review_date=REVIEW_DATE,
        ),
        EthicalRecruitmentRule(
            country_code="UK",
            rule_type="CODE_OF_PRACTICE",
            severity="info",
            title="UK Code of Practice Alignment with WHO Safeguards",
            guidance_text=(
                "UK NHS & ethical healthcare recruiters adhere to red/amber country guidance consistent with the WHO Global Code "
                "and prohibit charging recruitment fees to candidates."
            ),
            source_url=WHO_CODE_URL,
            review_date=REVIEW_DATE,
        ),
    ]
    for rule in default_other_rules:
        exists = (
            db.query(EthicalRecruitmentRule)
            .filter(
                EthicalRecruitmentRule.rule_type == rule.rule_type,
                EthicalRecruitmentRule.country_code == rule.country_code,
            )
            .first()
        )
        if not exists:
            db.add(rule)
    db.flush()

    # 6. Fraud Risk Indicators
    for code, title, desc, weight, pattern in FRAUD_INDICATORS:
        if not db.query(FraudRiskIndicator).filter(FraudRiskIndicator.code == code).first():
            db.add(
                FraudRiskIndicator(
                    code=code,
                    title=title,
                    description=desc,
                    weight=weight,
                    pattern_or_rule=pattern,
                )
            )

    # 7. Skills Taxonomy
    skill_map: Dict[str, Skill] = {}
    for s_name, s_cat in SKILLS_CATALOG:
        sk = db.query(Skill).filter(Skill.name == s_name).first()
        if not sk:
            sk = Skill(name=s_name, category=s_cat)
            db.add(sk)
            db.flush()
            counts["skills"] += 1
        skill_map[s_name] = sk

    # 8. Demo Users, Organizations, Profiles, and Curated Jobs
    def ensure_user(
        email: str,
        password: str,
        full_name: str,
        role_name: str,
        *,
        is_demo: bool = True,
    ) -> Tuple[User, bool]:
        u = db.query(User).filter(User.email == email).first()
        if u:
            return u, False
        u = User(
            email=email,
            password_hash=hash_password(password),
            full_name=full_name,
            role_id=role_map[role_name].id,
            is_active=True,
            is_demo=is_demo,
        )
        db.add(u)
        db.flush()
        counts["demo_users"] += 1
        return u, True

    # Candidate Demo 1: Ananya Sharma (India -> ICU Nurse preparing for UK / Germany / UAE)
    cand1, created1 = ensure_user(
        "ananya.sharma@demo.carebridge.ai",
        "DemoNurse2026!",
        "Ananya Sharma (Synthetic Demo)",
        "candidate",
    )
    if created1:
        p1 = ProfessionalProfile(
            user_id=cand1.id,
            display_name="Ananya Sharma (Synthetic Demo)",
            nationality_country_id=country_map["IN"].id,
            current_country_id=country_map["IN"].id,
            profession="Registered Nurse",
            years_experience=4.5,
            specialization="Critical Care & ICU Nursing",
            summary=(
                "Synthetic demo profile: ICU Registered Nurse with 4.5 years of tertiary hospital experience "
                "in mechanical ventilation, sepsis escalation, ABG interpretation, and ACLS emergency response."
            ),
            budget_usd=2200.0,
            available_weeks=30,
            preferred_countries_json=json.dumps(["UK", "DE", "AE"]),
            language_proficiency_json=json.dumps({"IELTS_overall": 6.5, "IELTS_writing": 6.0, "German_CEFR": "A2"}),
            exam_status_json=json.dumps({"UK_CBT": False, "UK_OSCE": False, "UAE_PROMETRIC": False, "DE_KENNTNISPRUEFUNG": False}),
            registration_status_json=json.dumps({"home_active_license": True, "good_standing": True, "NMC": False, "DHA": False, "DOH": False, "MOHAP": False, "DE_ANERKENNUNG": False}),
            resume_reviewed=True,
            is_synthetic=True,
        )
        db.add(p1)
        db.flush()
        for sk_name in [
            "Critical Care & ICU Monitoring",
            "Mechanical Ventilation Management",
            "Arterial Blood Gas (ABG) Analysis",
            "Sepsis Recognition & Escalation",
            "Medication Administration & IV Therapy",
            "Electronic Health Records (EHR)",
            "Advanced Cardiac Life Support (ACLS)",
            "Basic Life Support (BLS)",
        ]:
            db.add(ProfessionalSkill(profile_id=p1.id, skill_id=skill_map[sk_name].id, proficiency_level="Expert", is_verified=False, source="demo_profile"))
        db.add(Qualification(profile_id=p1.id, degree_title="BSc Nursing (4-Year)", institution="Apollo Institute of Nursing (Synthetic)", country="India", completion_year=2021, duration_years=4.0))
        db.add(Certification(profile_id=p1.id, name="Advanced Cardiac Life Support (ACLS)", issuing_body="AHA Training Center", issue_year=2024))
        db.add(Experience(profile_id=p1.id, job_title="Senior ICU Staff Nurse", facility_name="Metro Apex Heart Institute (Synthetic)", country="India", specialty="Critical Care & ICU", start_date="2022-01", end_date="Present", years_duration=4.5))
        db.add(CareerDigitalTwin(profile_id=p1.id, active_state_json=json.dumps({"baseline": True})))

    # Candidate Demo 2: Grace Mensah (Ghana — WHO Safeguard Listed Country)
    cand2, created2 = ensure_user(
        "grace.mensah@demo.carebridge.ai",
        "DemoNurse2026!",
        "Grace Mensah (Synthetic Demo)",
        "candidate",
    )
    if created2:
        p2 = ProfessionalProfile(
            user_id=cand2.id,
            display_name="Grace Mensah (Synthetic Demo)",
            nationality_country_id=country_map["GH"].id,
            current_country_id=country_map["GH"].id,
            profession="Registered Nurse",
            years_experience=5.0,
            specialization="Emergency & Trauma Nursing",
            summary="Synthetic demo profile: Emergency Registered Nurse with UK NMC CBT passed and OET Grade B seeking independent ethical mobility.",
            budget_usd=2600.0,
            available_weeks=24,
            preferred_countries_json=json.dumps(["UK", "AE"]),
            language_proficiency_json=json.dumps({"OET_grade": "B", "OET_writing": "B", "German_CEFR": "None"}),
            exam_status_json=json.dumps({"UK_CBT": True, "UK_OSCE": False, "UAE_PROMETRIC": False}),
            registration_status_json=json.dumps({"home_active_license": True, "good_standing": True, "NMC": False, "DHA": False}),
            resume_reviewed=True,
            is_synthetic=True,
        )
        db.add(p2)
        db.flush()
        for sk_name in [
            "Emergency & Triage Assessment",
            "Basic Life Support (BLS)",
            "Advanced Cardiac Life Support (ACLS)",
            "Infection Prevention & Control",
            "Wound Care & Dressing",
        ]:
            db.add(ProfessionalSkill(profile_id=p2.id, skill_id=skill_map[sk_name].id, proficiency_level="Expert", is_verified=False, source="demo_profile"))
        db.add(Qualification(profile_id=p2.id, degree_title="BSc Nursing", institution="Accra Nursing University (Synthetic)", country="Ghana", completion_year=2020, duration_years=4.0))
        db.add(CareerDigitalTwin(profile_id=p2.id, active_state_json=json.dumps({"baseline": True})))

    # Employer Demo 1 (UK NHS Trust)
    emp1_user, emp1_created = ensure_user(
        "recruiter@nhs-royaldemo.uk.example",
        "DemoEmployer2026!",
        "Dr. Eleanor Vance (Synthetic Demo)",
        "employer",
    )
    if emp1_created:
        org_uk = Organization(
            name="Royal Nightingale NHS Foundation Trust (Synthetic Demo)",
            country_id=country_map["UK"].id,
            jurisdiction_id=j_uk.id,
            org_type="Public NHS Hospital Trust",
            registration_number="NHS-DEMO-UK-901",
            website="https://royalnightingale.nhs.example",
            contact_email="recruiter@nhs-royaldemo.uk.example",
            verification_status="verified",
            verification_notes="Verified synthetic demo organization.",
            is_synthetic=True,
        )
        db.add(org_uk)
        db.flush()
        emp1 = Employer(user_id=emp1_user.id, organization_id=org_uk.id, job_title="Lead International Nurse Recruiter")
        db.add(emp1)
        db.flush()

        uk_job1 = Job(
            organization_id=org_uk.id,
            employer_id=emp1.id,
            country_id=country_map["UK"].id,
            jurisdiction_id=j_uk.id,
            title="Registered Nurse — Adult Intensive Care Unit (ICU)",
            specialty="Critical Care & ICU Nursing",
            description=(
                "Synthetic demo vacancy: Seeking experienced Adult ICU Registered Nurses proficient in mechanical ventilation, "
                "sepsis escalation, ABG analysis, and ACLS. Band 5 with OSCE sponsorship available upon NMC CBT & English clearance."
            ),
            min_experience_years=2.0,
            required_language="IELTS 7.0 (W 6.5) or OET B (W C+)",
            required_license="NMC PIN (or CBT + English ready for OSCE sponsorship)",
            salary_range="GBP 29,970 - GBP 36,483 / year (Band 5)",
            visa_sponsorship=True,
            relocation_support=True,
            status="open",
            fraud_risk_score=0.0,
            fraud_risk_level="low",
            fraud_flags_json="[]",
            is_synthetic=True,
        )
        db.add(uk_job1)
        db.flush()
        db.add_all([
            JobRequirement(job_id=uk_job1.id, requirement_type="license", requirement_value="NMC_PIN", is_mandatory=True),
            JobRequirement(job_id=uk_job1.id, requirement_type="language", requirement_value="IELTS_7.0_OR_OET_B", is_mandatory=True),
            JobRequirement(job_id=uk_job1.id, requirement_type="skill", requirement_value="Critical Care & ICU Monitoring", is_mandatory=False),
            JobRequirement(job_id=uk_job1.id, requirement_type="skill", requirement_value="Mechanical Ventilation Management", is_mandatory=False),
        ])

    # Employer Demo 2 (Dubai DHA + Suspicious Flag Demo Job)
    emp2_user, emp2_created = ensure_user(
        "talent@alzahra-demo.ae.example",
        "DemoEmployer2026!",
        "Tariq Al-Mansoor (Synthetic Demo)",
        "employer",
    )
    if emp2_created:
        org_ae = Organization(
            name="Al Zahra Horizon Medical Center — Dubai (Synthetic Demo)",
            country_id=country_map["AE"].id,
            jurisdiction_id=j_dha.id,
            org_type="Private Tertiary Hospital",
            registration_number="DHA-FAC-DEMO-402",
            website="https://alzahra-horizon.ae.example",
            contact_email="talent@alzahra-demo.ae.example",
            verification_status="verified",
            verification_notes="Verified synthetic Dubai DHA facility.",
            is_synthetic=True,
        )
        db.add(org_ae)
        db.flush()
        emp2 = Employer(user_id=emp2_user.id, organization_id=org_ae.id, job_title="Director of Clinical Talent")
        db.add(emp2)
        db.flush()

        ae_job = Job(
            organization_id=org_ae.id,
            employer_id=emp2.id,
            country_id=country_map["AE"].id,
            jurisdiction_id=j_dha.id,
            title="ICU Registered Nurse — Dubai (DHA Licensed / Eligible)",
            specialty="Critical Care & ICU Nursing",
            description=(
                "Synthetic demo vacancy: Dubai JCI-accredited ICU seeking Registered Nurses with BSN, active home license, "
                "DataFlow PSV, and DHA Eligibility Letter. Strong cardiac telemetry and sepsis protocol expertise."
            ),
            min_experience_years=2.0,
            required_language="English clinical fluency",
            required_license="DHA RN License / Eligibility Letter",
            salary_range="AED 9,500 - AED 13,500 / month",
            visa_sponsorship=True,
            relocation_support=True,
            status="open",
            fraud_risk_score=0.0,
            fraud_risk_level="low",
            fraud_flags_json="[]",
            is_synthetic=True,
        )
        db.add(ae_job)
        db.flush()
        db.add_all([
            JobRequirement(job_id=ae_job.id, requirement_type="license", requirement_value="DHA_RN", is_mandatory=True),
            JobRequirement(job_id=ae_job.id, requirement_type="psv", requirement_value="DATAFLOW_PSV", is_mandatory=True),
        ])

        # German clinic job (under verified org placeholder or separate German org)
        org_de = Organization(
            name="Charite-Partner Klinikum Berlin (Synthetic Demo)",
            country_id=country_map["DE"].id,
            jurisdiction_id=j_de.id,
            org_type="University Teaching Hospital",
            registration_number="DE-BLN-DEMO-771",
            website="https://klinikum-demo.de.example",
            contact_email="pflege@klinikum-demo.de.example",
            verification_status="verified",
            verification_notes="Verified synthetic German hospital.",
            is_synthetic=True,
        )
        db.add(org_de)
        db.flush()
        de_job = Job(
            organization_id=org_de.id,
            employer_id=None,
            country_id=country_map["DE"].id,
            jurisdiction_id=j_de.id,
            title="Pflegefachkraft — Intensivmedizin / ICU Nurse (Berlin)",
            specialty="Critical Care & ICU Nursing",
            description=(
                "Synthetic demo vacancy: Berlin ICU ward welcoming international Registered Nurses on the "
                "Anerkennung recognition pathway. Supports Anpassungslehrgang / Kenntnisprüfung and B2 German transition."
            ),
            min_experience_years=1.0,
            required_language="German CEFR B2 (B1 entry support)",
            required_license="German Pflegefachkraft Recognition (or Defizitbescheid)",
            salary_range="EUR 3,400 - EUR 4,200 / month (TVöD-P)",
            visa_sponsorship=True,
            relocation_support=True,
            status="open",
            fraud_risk_score=0.0,
            fraud_risk_level="low",
            fraud_flags_json="[]",
            is_synthetic=True,
        )
        db.add(de_job)
        db.flush()
        db.add_all([
            JobRequirement(job_id=de_job.id, requirement_type="license", requirement_value="DE_RECOGNITION", is_mandatory=True),
            JobRequirement(job_id=de_job.id, requirement_type="language", requirement_value="GERMAN_B2", is_mandatory=True),
        ])

        # Suspicious / Flagged Demo Listing to showcase Recruitment Fraud Risk Screening
        org_susp = Organization(
            name="Global FastTrack Nurse Placement Agency (Synthetic Unverified)",
            country_id=country_map["UK"].id,
            jurisdiction_id=j_uk.id,
            org_type="Recruitment Agency",
            registration_number="",
            website="",
            contact_email="fasttrack.nurse.jobs@gmail.com",
            verification_status="pending",
            verification_notes="Awaiting organization verification; synthetic fraud-screening test entity.",
            is_synthetic=True,
        )
        db.add(org_susp)
        db.flush()
        susp_job = Job(
            organization_id=org_susp.id,
            employer_id=None,
            country_id=country_map["UK"].id,
            jurisdiction_id=j_uk.id,
            title="Urgent London RN — Guaranteed Visa & Bypass NMC Exam",
            specialty="General Nursing",
            description=(
                "Synthetic fraud-screening demonstration listing: Instant UK placement with 100% guaranteed visa "
                "and no exam required. Candidates must pay deposit and upfront fee via wire transfer to secure slot. "
                "Contact fasttrack.nurse.jobs@gmail.com."
            ),
            min_experience_years=0.0,
            required_language="None",
            required_license="Bypass NMC",
            salary_range="GBP 85,000 / year",
            visa_sponsorship=True,
            relocation_support=False,
            status="flagged",
            fraud_risk_score=0.95,
            fraud_risk_level="high",
            fraud_flags_json=json.dumps([
                {"code": "UPFRONT_FEE", "title": "Request for Upfront Candidate Fee", "detail": "Mentions 'upfront fee', 'pay deposit', and 'wire transfer'."},
                {"code": "UNREALISTIC_GUARANTEE", "title": "Unrealistic Licensing or Visa Guarantee", "detail": "Claims '100% guaranteed visa', 'no exam required', and 'bypass NMC'."},
                {"code": "PERSONAL_EMAIL_DOMAIN", "title": "Free / Non-Institutional Contact Email", "detail": "Uses generic '@gmail.com' contact address."},
                {"code": "UNVERIFIED_ORG", "title": "Unverified Recruiting Organization", "detail": "Organization verification is pending."},
            ]),
            is_synthetic=True,
        )
        db.add(susp_job)
        db.flush()

    # Initial Administrator (configurable via ADMIN_EMAIL & ADMIN_INITIAL_PASSWORD)
    app_settings = get_settings()
    ensure_user(
        app_settings.ADMIN_EMAIL.strip().lower(),
        app_settings.ADMIN_INITIAL_PASSWORD,
        "CareBridge Platform Administrator" if app_settings.is_production else "CareBridge Platform Admin (Demo)",
        "admin",
        is_demo=not app_settings.is_production,
    )

    # Seed one sample application for Ananya so ATS & Employer Review work immediately
    db.flush()
    p_ananya = db.query(ProfessionalProfile).filter(ProfessionalProfile.user_id == cand1.id).first()
    first_uk_job = db.query(Job).filter(Job.title.like("%Adult Intensive Care Unit%")).first()
    if p_ananya and first_uk_job:
        existing_app = db.query(Application).filter(
            Application.job_id == first_uk_job.id, Application.profile_id == p_ananya.id
        ).first()
        if not existing_app:
            app_obj = Application(
                job_id=first_uk_job.id,
                profile_id=p_ananya.id,
                status="Under review",
                match_score_semantic=0.81,
                eligibility_status="PARTIALLY_ELIGIBLE_PENDING",
                cover_note="Synthetic demo application: 4.5 yrs ICU experience; preparing IELTS 7.0 and NMC CBT.",
            )
            db.add(app_obj)
            db.flush()
            db.add_all([
                ApplicationHistory(application_id=app_obj.id, from_status=None, to_status="Submitted", changed_by_user_id=cand1.id, note="Initial synthetic demo application submitted."),
                ApplicationHistory(application_id=app_obj.id, from_status="Submitted", to_status="Under review", changed_by_user_id=emp1_user.id, note="Moved to clinical & regulatory readiness review."),
            ])

    db.commit()
    return counts
