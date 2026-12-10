import io
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import fitz  # PyMuPDF
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
import spacy

_NLP = None


def get_nlp():
    global _NLP
    if _NLP is None:
        _NLP = spacy.load("en_core_web_sm")
    return _NLP


KNOWN_SKILLS: List[str] = [
    "Critical Care & ICU Monitoring",
    "Mechanical Ventilation Management",
    "Emergency & Triage Assessment",
    "Medication Administration & IV Therapy",
    "Infection Prevention & Control",
    "Wound Care & Dressing",
    "Cardiac Telemetry & ECG Interpretation",
    "Perioperative & Surgical Assistance",
    "Pediatric & Neonatal Care",
    "Geriatric & Long-Term Care",
    "Maternal & Obstetric Nursing",
    "Oncology & Infusion Therapy",
    "Renal Dialysis Nursing",
    "Mental Health & Psychiatric Care",
    "Electronic Health Records (EHR)",
    "Clinical Documentation & Handover (SBAR)",
    "Patient & Family Education",
    "Basic Life Support (BLS)",
    "Advanced Cardiac Life Support (ACLS)",
    "Pediatric Advanced Life Support (PALS)",
    "Sepsis Recognition & Escalation",
    "Arterial Blood Gas (ABG) Analysis",
    "Central Line & PICC Care",
    "Quality Improvement & Patient Safety",
]

SKILL_SYNONYMS: Dict[str, List[str]] = {
    "Critical Care & ICU Monitoring": ["icu", "intensive care", "critical care", "ccu", "hemodynamic monitoring"],
    "Mechanical Ventilation Management": ["mechanical ventilation", "ventilator", "intubation care", "bipap", "cpap"],
    "Emergency & Triage Assessment": ["emergency", "triage", "trauma", "er nurse", "a&e"],
    "Medication Administration & IV Therapy": ["iv therapy", "intravenous", "medication administration", "infusion pump"],
    "Infection Prevention & Control": ["infection control", "infection prevention", "sterile technique", "aseptic"],
    "Wound Care & Dressing": ["wound care", "pressure ulcer", "dressing", "vac therapy"],
    "Cardiac Telemetry & ECG Interpretation": ["ecg", "ekg", "telemetry", "cardiac monitoring", "arrhythmia"],
    "Perioperative & Surgical Assistance": ["perioperative", "operating theatre", "or nurse", "scrub nurse", "post-op"],
    "Pediatric & Neonatal Care": ["pediatric", "paediatric", "nicu", "neonatal", "picu"],
    "Geriatric & Long-Term Care": ["geriatric", "elderly care", "dementia", "palliative"],
    "Maternal & Obstetric Nursing": ["obstetric", "maternal", "labor and delivery", "midwifery", "postpartum"],
    "Oncology & Infusion Therapy": ["oncology", "chemotherapy", "radiation nursing"],
    "Renal Dialysis Nursing": ["dialysis", "hemodialysis", "renal", "crrt"],
    "Mental Health & Psychiatric Care": ["psychiatric", "mental health", "behavioral health"],
    "Electronic Health Records (EHR)": ["ehr", "emr", "epic", "cerner", "electronic health record"],
    "Clinical Documentation & Handover (SBAR)": ["sbar", "handover", "clinical documentation", "charting"],
    "Patient & Family Education": ["patient education", "family counseling", "discharge planning"],
    "Basic Life Support (BLS)": ["bls", "basic life support"],
    "Advanced Cardiac Life Support (ACLS)": ["acls", "advanced cardiac life support"],
    "Pediatric Advanced Life Support (PALS)": ["pals", "pediatric advanced life support"],
    "Sepsis Recognition & Escalation": ["sepsis", "early warning score", "news2", "escalation"],
    "Arterial Blood Gas (ABG) Analysis": ["abg", "arterial blood gas", "blood gas"],
    "Central Line & PICC Care": ["central line", "picc", "cvp", "cvc care"],
    "Quality Improvement & Patient Safety": ["quality improvement", "patient safety", "clinical audit"],
}

SPECIALIZATIONS = [
    ("Critical Care & ICU Nursing", ["icu", "intensive care", "critical care"]),
    ("Emergency & Trauma Nursing", ["emergency", "trauma", "triage", "a&e"]),
    ("Perioperative Nursing", ["operating theatre", "perioperative", "surgical ward"]),
    ("Pediatric & Neonatal Nursing", ["pediatric", "paediatric", "nicu", "neonatal"]),
    ("Cardiac & Telemetry Nursing", ["cardiac", "cardiothoracic", "telemetry", "ccu"]),
    ("Oncology Nursing", ["oncology", "chemotherapy"]),
    ("Geriatric Nursing", ["geriatric", "elderly", "rehabilitation"]),
]

MAX_RESUME_BYTES = 10 * 1024 * 1024


class ResumeExtractionError(ValueError):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def extract_pdf_text(file_bytes: bytes, filename: str) -> Tuple[str, int]:
    """Validate and extract text from a PDF using PyMuPDF with clear error handling."""
    if not filename.lower().endswith(".pdf"):
        raise ResumeExtractionError(
            "UNSUPPORTED_FILE_TYPE",
            "Only PDF resumes are supported for automated extraction. Please upload a .pdf document.",
        )
    if len(file_bytes) == 0:
        raise ResumeExtractionError("EMPTY_FILE", "The uploaded PDF file is empty (0 bytes).")
    if len(file_bytes) > MAX_RESUME_BYTES:
        raise ResumeExtractionError("FILE_TOO_LARGE", "Resume exceeds the 10 MB upload limit.")
    if not file_bytes.lstrip().startswith(b"%PDF-"):
        raise ResumeExtractionError(
            "INVALID_PDF_HEADER",
            "File does not have a valid PDF signature (%PDF-). Please upload an authentic PDF export.",
        )

    try:
        doc = fitz.open(stream=file_bytes, filetype="pdf")
    except Exception as exc:
        raise ResumeExtractionError(
            "CORRUPTED_PDF",
            f"Unable to parse PDF structure: {exc}",
        ) from exc

    try:
        if doc.is_encrypted or doc.needs_pass:
            raise ResumeExtractionError(
                "ENCRYPTED_PDF",
                "This PDF is password-protected or encrypted. Please upload an unlocked PDF copy.",
            )
        page_count = len(doc)
        if page_count == 0:
            raise ResumeExtractionError("EMPTY_PDF", "The PDF document contains zero pages.")

        pages_text = [page.get_text("text") or "" for page in doc]
        full_text = "\n".join(pages_text).strip()
        if len(full_text) < 25:
            raise ResumeExtractionError(
                "NO_EXTRACTABLE_TEXT",
                "No selectable text was found in this PDF (it may be a scanned image). Please upload a text-based PDF or enter profile fields manually.",
            )
        return full_text, page_count
    finally:
        doc.close()


def parse_resume_text(raw_text: str) -> Dict[str, Any]:
    """Extract structured healthcare profile fields from resume text with explicit unverified provenance."""
    lower = raw_text.lower()
    nlp = get_nlp()
    doc = nlp(raw_text[:25000])

    # 1. Role detection
    profession = "Registered Nurse"
    if re.search(r"\b(registered nurse|staff nurse|icu nurse|critical care nurse|rn|pflegefach)\b", lower):
        profession = "Registered Nurse"
    elif "midwife" in lower:
        profession = "Registered Midwife"

    # 2. Qualifications
    qualifications: List[Dict[str, Any]] = []
    qual_patterns = [
        (r"\b(b\.?sc\.?\s*nursing|bachelor of science in nursing|bsn)\b", "BSc Nursing (BSN)", 4.0),
        (r"\b(m\.?sc\.?\s*nursing|master of science in nursing|msn)\b", "MSc Nursing (MSN)", 2.0),
        (r"\b(gnm|general nursing and midwifery|diploma in nursing)\b", "General Nursing & Midwifery (GNM)", 3.0),
        (r"\b(post[\s-]?basic\s*b\.?sc\.?\s*nursing)\b", "Post-Basic BSc Nursing", 2.0),
    ]
    seen_quals = set()
    for pat, title, dur in qual_patterns:
        if re.search(pat, lower) and title not in seen_quals:
            seen_quals.add(title)
            year_match = re.search(rf"{pat}.*?(19\d\d|20[0-2]\d)", lower, re.DOTALL)
            qualifications.append(
                {
                    "degree_title": title,
                    "duration_years": dur,
                    "completion_year": int(year_match.group(2)) if year_match and year_match.lastindex and year_match.lastindex >= 2 else None,
                    "verification_status": "unverified_extracted",
                }
            )

    # 3. Clinical Skills
    skills: List[str] = []
    for canonical, aliases in SKILL_SYNONYMS.items():
        if any(alias in lower for alias in aliases):
            skills.append(canonical)

    # 4. Specializations
    detected_specs: List[str] = []
    for spec_name, terms in SPECIALIZATIONS:
        if any(t in lower for t in terms):
            detected_specs.append(spec_name)
    primary_spec = detected_specs[0] if detected_specs else "General Nursing"

    # 5. Experience years
    years_matches = re.findall(r"(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\s*(?:of\s*)?(?:clinical|nursing|icu|hospital|work)?\s*experience", lower)
    if not years_matches:
        years_matches = re.findall(r"experience\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)", lower)
    years_exp = max((float(y) for y in years_matches), default=0.0)
    years_exp = min(years_exp, 45.0)

    # 6. Certifications
    certifications: List[str] = []
    for cert_pat, cert_label in [
        (r"\bbls\b|basic life support", "Basic Life Support (BLS)"),
        (r"\bacls\b|advanced cardiac life support", "Advanced Cardiac Life Support (ACLS)"),
        (r"\bpals\b|pediatric advanced life support", "Pediatric Advanced Life Support (PALS)"),
        (r"\btncc\b", "Trauma Nursing Core Course (TNCC)"),
        (r"\bccrn\b", "Critical Care Registered Nurse (CCRN)"),
        (r"\bdataflow\b|primary source verification", "DataFlow Primary Source Verification"),
    ]:
        if re.search(cert_pat, lower):
            certifications.append(cert_label)

    # 7. Language Proficiency (including individual IELTS & OET components when stated)
    language_proficiency: Dict[str, Any] = {}
    ielts_match = re.search(r"ielts[^\d]{0,25}(\d\.\d|\d)", lower)
    if ielts_match:
        language_proficiency["IELTS_overall"] = float(ielts_match.group(1))
        for comp_name, comp_key in [
            ("listening", "IELTS_listening"),
            ("reading", "IELTS_reading"),
            ("speaking", "IELTS_speaking"),
            ("writing", "IELTS_writing"),
        ]:
            m_comp = re.search(rf"\b{comp_name}\b[^\d]{{0,12}}(\d\.\d|\d)", lower)
            if m_comp:
                language_proficiency[comp_key] = float(m_comp.group(1))
    oet_match = re.search(r"oet[^\w]{0,20}(grade\s*[abc]\+?|b\b|c\+|a\b)", lower)
    if oet_match:
        language_proficiency["OET_grade"] = oet_match.group(1).upper().replace("GRADE", "").strip()
        for comp_name, comp_key in [
            ("listening", "OET_listening"),
            ("reading", "OET_reading"),
            ("speaking", "OET_speaking"),
            ("writing", "OET_writing"),
        ]:
            m_comp = re.search(rf"\b{comp_name}\b[^\w]{{0,10}}(grade\s*)?([abc]\+?)\b", lower)
            if m_comp:
                language_proficiency[comp_key] = m_comp.group(2).upper().strip()
    german_match = re.search(r"(?:german|deutsch|goethe|telc)[^\w]{0,25}(a1|a2|b1|b2|c1|c2)", lower)
    if german_match:
        language_proficiency["German_CEFR"] = german_match.group(1).upper()

    # 8. Professional Registrations & Exams
    registrations: List[str] = []
    exams_detected: Dict[str, bool] = {}
    for pat, label in [
        (r"\bnmc\s*pin\b|registered with nmc", "UK NMC PIN"),
        (r"\bdha\b.*(?:license|eligible|eligibility)", "UAE DHA License / Eligibility"),
        (r"\bdoh\b|\bhaad\b.*(?:license|eligible)", "UAE DoH Abu Dhabi License"),
        (r"\bmohap\b.*(?:license|eligible)", "UAE MOHAP License"),
        (r"good standing|certificate of good standing|\bcgs\b", "Certificate of Good Standing"),
        (r"indian nursing council|\binc\b|state nursing council|nursing and midwifery council", "Home Country Nursing Registration"),
    ]:
        if re.search(pat, lower):
            registrations.append(label)

    if re.search(r"\b(?:nmc\s*)?cbt\b.*?(?:passed|cleared|completed)|passed\s*(?:nmc\s*)?cbt", lower):
        exams_detected["UK_CBT"] = True
    if re.search(r"\bosce\b.*?(?:passed|cleared|completed)|passed\s*osce", lower):
        exams_detected["UK_OSCE"] = True
    if re.search(r"prometric.*?(?:passed|cleared)|passed\s*prometric", lower):
        exams_detected["UAE_PROMETRIC"] = True

    # Extract organization entities via spaCy for transparent review metadata
    orgs = []
    for ent in doc.ents:
        if ent.label_ == "ORG" and len(ent.text.strip()) > 2 and ent.text.strip() not in orgs:
            orgs.append(ent.text.strip())
            if len(orgs) >= 8:
                break

    return {
        "verification_status": "unverified_extracted",
        "requires_user_review": True,
        "disclaimer": (
            "Extracted automatically from your PDF resume. Please review and confirm all fields; "
            "extracted details are not treated as externally verified credentials."
        ),
        "profession": profession,
        "specialization": primary_spec,
        "specializations": detected_specs or [primary_spec],
        "years_experience": years_exp,
        "qualifications": qualifications,
        "skills": skills,
        "certifications": certifications,
        "language_proficiency": language_proficiency,
        "registrations": registrations,
        "exams_detected": exams_detected,
        "detected_organizations": orgs,
        "raw_text_preview": raw_text[:1200],
    }


def generate_synthetic_sample_resumes(output_dir: Path) -> List[Path]:
    """Generate clean, non-PII synthetic PDF resumes for demonstration and testing."""
    output_dir.mkdir(parents=True, exist_ok=True)
    samples = [
        (
            "synthetic_icu_nurse_ananya.pdf",
            [
                "ANANYA SHARMA (SYNTHETIC DEMO RESUME)",
                "Registered Nurse — Adult Critical Care & ICU Nursing",
                "Email: ananya.sharma@demo.carebridge.ai | Location: Bengaluru, India",
                "",
                "PROFESSIONAL SUMMARY",
                "Registered Nurse with 4.5 years of experience in tertiary cardiac and medical ICU wards.",
                "Active Home Country Nursing Registration (Karnataka State Nursing Council) with Certificate of Good Standing.",
                "",
                "EDUCATION",
                "- BSc Nursing (4-Year Full-Time), Apollo Institute of Nursing (Synthetic), 2021",
                "",
                "CLINICAL SKILLS & COMPETENCIES",
                "- Critical Care & ICU Monitoring, Mechanical Ventilation Management, ABG Analysis",
                "- Sepsis Recognition & Escalation, Central Line & PICC Care, Medication Administration & IV Therapy",
                "- Electronic Health Records (EHR), SBAR Clinical Handover, Infection Prevention & Control",
                "",
                "CERTIFICATIONS & LANGUAGE PROFICIENCY",
                "- Advanced Cardiac Life Support (ACLS) & Basic Life Support (BLS)",
                "- IELTS Academic Overall 6.5 (Reading 7.0, Listening 7.0, Speaking 7.0, Writing 6.0)",
                "- German Language CEFR A2 (currently studying toward B2 Pflege)",
            ],
        ),
        (
            "synthetic_er_nurse_grace.pdf",
            [
                "GRACE MENSAH (SYNTHETIC DEMO RESUME)",
                "Registered Nurse — Emergency & Trauma Nursing",
                "Email: grace.mensah@demo.carebridge.ai | Location: Accra, Ghana",
                "",
                "PROFESSIONAL SUMMARY",
                "Dedicated Emergency Registered Nurse with 5 years of experience in acute trauma triage.",
                "Passed NMC CBT (Pearson VUE) and OET Nursing Grade B. Holds active home nursing license and Good Standing.",
                "",
                "EDUCATION",
                "- BSc Nursing, Accra Nursing University (Synthetic), 2020",
                "",
                "CLINICAL SKILLS & CERTIFICATIONS",
                "- Emergency & Triage Assessment, Wound Care & Dressing, Infection Prevention & Control",
                "- Basic Life Support (BLS), Advanced Cardiac Life Support (ACLS)",
            ],
        ),
    ]

    paths: List[Path] = []
    for filename, lines in samples:
        target = output_dir / filename
        buf = io.BytesIO()
        c = canvas.Canvas(buf, pagesize=letter)
        y = 750
        for idx, line in enumerate(lines):
            c.setFont("Helvetica-Bold" if idx == 0 or line.isupper() and len(line) > 3 else "Helvetica", 12 if idx == 0 else 10)
            c.drawString(54, y, line)
            y -= 18 if idx == 0 else 15
        c.save()
        target.write_bytes(buf.getvalue())
        paths.append(target)
    return paths
