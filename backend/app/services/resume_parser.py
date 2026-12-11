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


CANONICAL_PROFESSIONS: Tuple[str, ...] = (
    "Registered Nurse",
    "Doctor",
    "Pharmacist",
    "Physiotherapist",
    "Laboratory Technician",
    "Other Healthcare Professional",
    "Engineering / Technology",
    "Other Profession",
    "Unknown or Insufficient Information",
)

HEALTHCARE_PROFESSIONS = {
    "Registered Nurse",
    "Doctor",
    "Pharmacist",
    "Physiotherapist",
    "Laboratory Technician",
    "Other Healthcare Professional",
}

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

# Strictly clinical nursing skills matched with word boundaries and domain context (never naive substrings!)
SKILL_SYNONYMS: Dict[str, List[str]] = {
    "Critical Care & ICU Monitoring": [
        "icu",
        "intensive care",
        "critical care",
        "ccu",
        "hemodynamic monitoring",
        "icu monitoring",
        "critical care monitoring",
    ],
    "Mechanical Ventilation Management": ["mechanical ventilation", "ventilator management", "intubation care", "bipap", "cpap"],
    "Emergency & Triage Assessment": ["emergency nurse", "emergency department", "emergency ward", "triage", "trauma care", "er nurse", "a&e"],
    "Medication Administration & IV Therapy": ["iv therapy", "intravenous therapy", "medication administration", "infusion pump", "cannulation"],
    "Infection Prevention & Control": ["infection control", "infection prevention", "sterile technique", "aseptic technique"],
    "Wound Care & Dressing": ["wound care", "pressure ulcer", "wound dressing", "vac therapy"],
    "Cardiac Telemetry & ECG Interpretation": ["ecg interpretation", "ekg interpretation", "cardiac telemetry", "cardiac monitoring", "arrhythmia monitoring"],
    "Perioperative & Surgical Assistance": ["perioperative nursing", "operating theatre", "or nurse", "scrub nurse", "post-op care"],
    "Pediatric & Neonatal Care": ["pediatric nursing", "paediatric nursing", "nicu", "neonatal care", "picu"],
    "Geriatric & Long-Term Care": ["geriatric nursing", "elderly care", "dementia care", "palliative care"],
    "Maternal & Obstetric Nursing": ["obstetric nursing", "maternal care", "labor and delivery", "midwifery", "postpartum care"],
    "Oncology & Infusion Therapy": ["oncology nursing", "chemotherapy administration", "radiation nursing"],
    "Renal Dialysis Nursing": ["dialysis nursing", "hemodialysis", "renal dialysis", "crrt"],
    "Mental Health & Psychiatric Care": ["psychiatric nursing", "mental health nursing", "behavioral health care"],
    "Electronic Health Records (EHR)": ["electronic health record", "electronic medical record", "ehr", "emr", "epic ehr", "cerner"],
    "Clinical Documentation & Handover (SBAR)": ["sbar", "clinical handover", "clinical documentation", "nursing charting"],
    "Patient & Family Education": ["patient education", "family counseling", "discharge planning"],
    "Basic Life Support (BLS)": ["bls", "basic life support"],
    "Advanced Cardiac Life Support (ACLS)": ["acls", "advanced cardiac life support"],
    "Pediatric Advanced Life Support (PALS)": ["pals", "pediatric advanced life support"],
    "Sepsis Recognition & Escalation": ["sepsis recognition", "sepsis escalation", "early warning score", "news2"],
    "Arterial Blood Gas (ABG) Analysis": ["abg", "arterial blood gas", "blood gas analysis"],
    "Central Line & PICC Care": ["central line", "picc line", "picc care", "cvp", "cvc care"],
    "Quality Improvement & Patient Safety": ["clinical quality improvement", "patient safety", "clinical audit"],
}

SPECIALIZATIONS: List[Tuple[str, List[str]]] = [
    ("Critical Care & ICU Nursing", ["icu", "intensive care", "critical care"]),
    ("Emergency & Trauma Nursing", ["emergency department", "emergency room", "emergency nurse", "emergency ward", "trauma triage", "acute trauma", "triage", "a&e"]),
    ("Perioperative Nursing", ["operating theatre", "perioperative", "surgical ward", "scrub nurse"]),
    ("Pediatric & Neonatal Nursing", ["pediatric nursing", "paediatric nursing", "nicu", "neonatal", "picu", "paediatric ward", "pediatric ward"]),
    ("Cardiac & Telemetry Nursing", ["cardiac icu", "cardiothoracic", "cardiac telemetry", "ccu"]),
    ("Oncology Nursing", ["oncology", "chemotherapy"]),
    ("Geriatric Nursing", ["geriatric", "elderly care", "dementia care"]),
]

TECHNICAL_SKILL_KEYWORDS: List[Tuple[str, str]] = [
    ("Python", r"\bpython\b"),
    ("PyTorch", r"\bpytorch\b"),
    ("TensorFlow", r"\btensorflow\b"),
    ("Keras", r"\bkeras\b"),
    ("Scikit-Learn", r"\bscikit[\s-]?learn\b|\bsklearn\b"),
    ("U-Net", r"\bu[\s-]?net\b"),
    ("Convolutional Neural Networks (CNN)", r"\bcnn\b|\bconvolutional neural network"),
    ("Recurrent Neural Networks (RNN/LSTM)", r"\brnn\b|\blstm\b"),
    ("Sentence Transformers", r"\bsentence[\s-]?transformers\b"),
    ("Hugging Face Transformers", r"\bhugging\s*face\b|\btransformers\b"),
    ("Natural Language Processing (NLP)", r"\bnlp\b|\bnatural language processing\b"),
    ("Large Language Models / RAG", r"\bllm\b|\brag\b|\bretrieval[\s-]augmented\b"),
    ("Computer Vision", r"\bcomputer vision\b|\bimage segmentation\b|\bobject detection\b|\bopencv\b"),
    ("Medical Image Processing", r"\bmedical imaging\b|\bdicom\b|\bmri segmentation\b"),
    ("Machine Learning", r"\bmachine learning\b"),
    ("Deep Learning", r"\bdeep learning\b"),
    ("Data Science & Analytics", r"\bdata science\b|\bdata analysis\b|\bpandas\b|\bnumpy\b"),
    ("SQL & Databases", r"\bsql\b|\bpostgresql\b|\bmysql\b|\bsqlite\b|\bmongodb\b"),
    ("FastAPI / Backend APIs", r"\bfastapi\b|\bdjango\b|\bflask\b|\brest api\b"),
    ("React / TypeScript", r"\breact\b|\btypescript\b|\bjavascript\b|\bnode\.?js\b"),
    ("Docker & Cloud", r"\bdocker\b|\bkubernetes\b|\baws\b|\bazure\b|\bgcp\b"),
    ("Git & Version Control", r"\bgit\b|\bgithub\b"),
    ("System Monitoring & Observability", r"\bsystem monitoring\b|\bprometheus\b|\bgrafana\b|\balerting\b|\banomaly detection\b"),
    ("Java", r"\bjava\b"),
    ("C++", r"\bc\+\+"),
]

GENERAL_SKILL_KEYWORDS: List[Tuple[str, str]] = [
    ("Financial Accounting", r"\bfinancial accounting\b|\bgeneral ledger\b|\bbalance sheet\b"),
    ("Auditing & Assurance", r"\baudit(?:ing)?\b|\bstatutory audit\b|\binternal audit\b"),
    ("Taxation & GST", r"\btaxation\b|\bgst\b|\bincome tax\b|\bvat filing\b"),
    ("Financial Reconciliation", r"\breconciliation\b|\baccounts payable\b|\baccounts receivable\b"),
    ("Tally / ERP", r"\btally\b|\bsap fico\b|\bquickbooks\b"),
    ("Financial Modeling & Excel", r"\bfinancial modeling\b|\bmicrosoft excel\b|\bexcel\b"),
]

MAX_RESUME_BYTES = 10 * 1024 * 1024

_NON_ORG_EXACT = {
    "python",
    "pytorch",
    "tensorflow",
    "keras",
    "scikit-learn",
    "sklearn",
    "u-net",
    "unet",
    "cnn",
    "rnn",
    "lstm",
    "nlp",
    "llm",
    "rag",
    "bert",
    "gpt",
    "sentence transformers",
    "transformers",
    "hugging face",
    "huggingface",
    "opencv",
    "pandas",
    "numpy",
    "sql",
    "postgresql",
    "mysql",
    "sqlite",
    "mongodb",
    "fastapi",
    "django",
    "flask",
    "react",
    "typescript",
    "javascript",
    "docker",
    "kubernetes",
    "aws",
    "gcp",
    "azure",
    "git",
    "github",
    "java",
    "c++",
    "tally",
    "excel",
    "ifrs",
    "gaap",
    "gst",
    "bls",
    "acls",
    "pals",
    "ielts",
    "oet",
    "cefr",
    "nmc",
    "cbt",
    "osce",
    "dha",
    "doh",
    "mohap",
    "icu",
    "nicu",
    "picu",
    "opd",
    "ccu",
    "ehr",
    "emr",
    "sbar",
    "resume",
    "curriculum vitae",
    "summary",
    "skills",
    "projects",
    "education",
    "experience",
    "certifications",
    "achievements",
    "extracurricular",
    "artificial intelligence",
    "data science",
    "machine learning",
    "deep learning",
    "computer science",
    "ai & data science",
    "artificial intelligence and data science",
}

_NON_ORG_SUBSTRINGS = (
    "b.tech",
    "btech",
    "m.tech",
    "b.sc",
    "bsc",
    "m.sc",
    "msc",
    "b.e.",
    "b.com",
    "m.com",
    "mbbs",
    "b.pharm",
    "pharmd",
    "bachelor",
    "master",
    "diploma",
    "artificial intelligence",
    "data science",
    "machine learning",
    "deep learning",
    "sentence transformer",
    "u-net",
    "neural network",
    "gmail.com",
    "http://",
    "https://",
)

_INSTITUTION_WORDS = ("university", "college", "institute", "school of", "academy", "polytechnic", "iit", "nit", "iiit")
_EMPLOYER_SUFFIXES = (
    "hospital",
    "hospitals",
    "clinic",
    "clinics",
    "medical center",
    "medical centre",
    "nhs",
    "trust",
    "health",
    "healthcare",
    "infirmary",
    "pharmacy",
    "labs",
    "laboratories",
    "diagnostics",
    "technologies",
    "solutions",
    "systems",
    "soft",
    "analytics",
    "corp",
    "inc",
    "ltd",
    "limited",
    "pvt",
    "llp",
    "gmbh",
    "bank",
    "associates",
    "consultants",
    "services",
)


class ResumeExtractionError(ValueError):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def _has_term(text: str, term: str) -> bool:
    """Strict token-boundary match so substrings never leak across unrelated words (e.g. 'icu' in 'curriculum')."""
    if not text or not term:
        return False
    pattern = rf"(?<![a-z0-9]){re.escape(term)}(?![a-z0-9])"
    return re.search(pattern, text, flags=re.IGNORECASE) is not None


def _find_regex_evidence(text: str, pattern: str, max_hits: int = 2) -> List[str]:
    hits: List[str] = []
    for m in re.finditer(pattern, text, flags=re.IGNORECASE):
        snippet = m.group(0).strip()
        if snippet and snippet not in hits:
            hits.append(snippet)
            if len(hits) >= max_hits:
                break
    return hits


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
            "We could not read this PDF file. Please upload a clean, undamaged text-based PDF export.",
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
        if len(full_text) < 15:
            raise ResumeExtractionError(
                "NO_EXTRACTABLE_TEXT",
                "No selectable text was found in this PDF (it may be blank or scanned as an image). Please upload a text-based PDF or enter profile details manually.",
            )
        return full_text, page_count
    finally:
        doc.close()


def _split_sections(raw_text: str) -> Dict[str, List[str]]:
    """Split resume text into structural sections to avoid treating academic projects or skills as employment."""
    sections: Dict[str, List[str]] = {
        "header": [],
        "summary": [],
        "education": [],
        "experience": [],
        "projects": [],
        "skills": [],
        "certifications": [],
        "other": [],
    }
    heading_rules = [
        ("summary", r"^(?:professional\s+)?(?:summary|profile|objective|about\s*me|career\s*summary)\b"),
        ("education", r"^(?:education|academic\s+background|academic\s+qualifications|qualifications)\b"),
        (
            "experience",
            r"^(?:work\s+experience|professional\s+experience|clinical\s+experience|employment(?:\s+history)?|experience|internships?)\b",
        ),
        (
            "projects",
            r"^(?:projects|academic\s+projects|key\s+projects|personal\s+projects|research\s+projects|capstone\s+projects)\b",
        ),
        (
            "skills",
            r"^(?:skills|technical\s+skills|clinical\s+skills(?:\s*&\s*competencies)?|core\s+competencies|tools\s*&\s*technologies|technologies)\b",
        ),
        (
            "certifications",
            r"^(?:certifications?(?:\s*&\s*licens(?:e|ing|ure))?|certifications?\s*&\s*language\s*proficiency|licenses?|registrations?|awards|achievements|extracurricular)\b",
        ),
    ]

    current = "header"
    for raw_line in raw_text.splitlines():
        line = re.sub(r"\s+", " ", raw_line).strip()
        if not line:
            continue
        cleaned_heading = re.sub(r"[:\-–—]+$", "", line).strip().lower()
        switched = False
        if len(cleaned_heading) <= 55:
            for sec_name, pat in heading_rules:
                if re.match(pat, cleaned_heading):
                    current = sec_name
                    switched = True
                    break
        if not switched:
            sections[current].append(line)
    return sections


def _extract_candidate_name(header_lines: List[str], nlp_doc) -> str:
    """Conservatively extract candidate's personal name from top header lines."""
    skip_words = (
        "resume",
        "curriculum",
        "vitae",
        "summary",
        "contact",
        "email",
        "phone",
        "linkedin",
        "github",
        "portfolio",
        "registered nurse",
        "software engineer",
        "data scientist",
        "artificial intelligence",
        "data science",
        "b.tech",
        "b.sc",
        "bsn",
        "mbbs",
        "b.pharm",
        "accountant",
        "skills",
    )
    for line in header_lines[:4]:
        low = line.lower()
        if "@" in line or "http" in low or re.search(r"\d{4,}", line):
            continue
        if any(sw in low for sw in skip_words):
            continue
        cleaned = re.sub(r"\(synthetic.*?\)", "", line, flags=re.IGNORECASE).strip(" |•-")
        words = cleaned.split()
        if 2 <= len(words) <= 4 and all(re.match(r"^[A-Za-z.\-']+$", w) for w in words):
            return cleaned.title() if cleaned.isupper() else cleaned

    if header_lines:
        hdr_doc = nlp_doc.vocab if False else None
    for ent in nlp_doc.ents:
        if ent.label_ == "PERSON" and ent.start_char < 180:
            candidate = ent.text.strip()
            if 2 <= len(candidate.split()) <= 4 and not any(sw in candidate.lower() for sw in skip_words):
                return candidate
    return ""


def _extract_qualifications_all_domains(raw_text: str, edu_lines: List[str]) -> List[Dict[str, Any]]:
    """Extract both nursing/healthcare degrees and general engineering/business qualifications accurately."""
    scope_text = "\n".join(edu_lines) if edu_lines else raw_text
    qualifications: List[Dict[str, Any]] = []
    seen = set()

    def _add_qual(title: str, dur: float, is_nursing: bool, snippet: str, line_hint: str = ""):
        key = title.lower()
        if key in seen:
            return
        seen.add(key)
        yr_m = re.search(r"\b(19\d\d|20[0-3]\d)\b", line_hint or snippet)
        inst = ""
        for part in re.split(r"[,|–—\-]", line_hint):
            p_clean = part.strip()
            if any(w in p_clean.lower() for w in _INSTITUTION_WORDS) and len(p_clean) <= 120:
                inst = p_clean
                break
        qualifications.append(
            {
                "degree_title": title,
                "institution": inst,
                "duration_years": dur,
                "completion_year": int(yr_m.group(1)) if yr_m else None,
                "is_nursing_degree": is_nursing,
                "verification_status": "unverified_extracted",
            }
        )

    # Search education lines first, falling back to full text for healthcare degrees
    lines_to_scan = edu_lines if edu_lines else [l.strip() for l in raw_text.splitlines() if l.strip()]

    nursing_patterns = [
        (r"\b(?:post[\s-]?basic\s*b\.?\s*sc\.?\s*nursing)\b", "Post-Basic BSc Nursing", 2.0),
        (r"\b(?:b\.?\s*sc\.?\s*(?:\(\s*hons\.?\s*\)\s*)?nursing|bachelor\s+of\s+science\s+in\s+nursing|\bbsn\b)\b", "BSc Nursing (BSN)", 4.0),
        (r"\b(?:m\.?\s*sc\.?\s*nursing|master\s+of\s+science\s+in\s+nursing|\bmsn\b)\b", "MSc Nursing (MSN)", 2.0),
        (r"\b(?:gnm|general\s+nursing\s+and\s+midwifery|diploma\s+in\s+nursing)\b", "General Nursing & Midwifery (GNM)", 3.0),
    ]
    for line in lines_to_scan:
        for pat, label, dur in nursing_patterns:
            m = re.search(pat, line, re.IGNORECASE)
            if m:
                _add_qual(label, dur, True, m.group(0), line)

    healthcare_other_patterns = [
        (r"\bmbbs\b|bachelor\s+of\s+medicine(?:,\s*bachelor\s+of\s+surgery)?", "MBBS (Bachelor of Medicine & Surgery)", 5.5),
        (r"\b(?:md|doctor\s+of\s+medicine)\b(?!\s*file)", "Doctor of Medicine (MD)", 3.0),
        (r"\b(?:b\.?\s*pharm|bachelor\s+of\s+pharmacy)\b", "B.Pharm (Bachelor of Pharmacy)", 4.0),
        (r"\b(?:m\.?\s*pharm|master\s+of\s+pharmacy)\b", "M.Pharm (Master of Pharmacy)", 2.0),
        (r"\bpharm\.?\s*d\b|doctor\s+of\s+pharmacy", "PharmD (Doctor of Pharmacy)", 6.0),
        (r"\b(?:bpt|bachelor\s+of\s+physiotherapy)\b", "BPT (Bachelor of Physiotherapy)", 4.5),
        (r"\b(?:mpt|master\s+of\s+physiotherapy)\b", "MPT (Master of Physiotherapy)", 2.0),
        (r"\b(?:bmlt|dmlt|b\.?\s*sc\.?\s*(?:in\s+)?medical\s+lab(?:oratory)?\s+tech(?:nology)?)\b", "Medical Laboratory Technology", 3.0),
    ]
    for line in lines_to_scan:
        for pat, label, dur in healthcare_other_patterns:
            m = re.search(pat, line, re.IGNORECASE)
            if m:
                # Avoid matching "MD" inside non-degree tech prose like ".md" or "AMD"
                if label == "Doctor of Medicine (MD)" and re.search(r"(?:amd|\.md\b|markdown)", line, re.IGNORECASE):
                    continue
                _add_qual(label, dur, False, m.group(0), line)

    general_degree_patterns = [
        (
            r"\b(?:b\.?\s*tech|bachelor\s+of\s+technology|b\.?\s*e\.?|bachelor\s+of\s+engineering)(?:\s+(?:in\s+)?[a-z][a-z\s,&/\-]{2,65})?",
            4.0,
        ),
        (
            r"\b(?:m\.?\s*tech|master\s+of\s+technology|m\.?\s*e\.?|master\s+of\s+engineering)(?:\s+(?:in\s+)?[a-z][a-z\s,&/\-]{2,65})?",
            2.0,
        ),
        (
            r"\b(?:b\.?\s*sc\.?|bachelor\s+of\s+science|b\.?\s*s\.?)\s+(?:in\s+)?(?!nursing\b)[a-z][a-z\s,&/\-]{2,55}",
            3.0,
        ),
        (
            r"\b(?:m\.?\s*sc\.?|master\s+of\s+science|m\.?\s*s\.?)\s+(?:in\s+)?(?!nursing\b)[a-z][a-z\s,&/\-]{2,55}",
            2.0,
        ),
        (r"\b(?:bca|bachelor\s+of\s+computer\s+applications)\b", 3.0),
        (r"\b(?:mca|master\s+of\s+computer\s+applications)\b", 2.0),
        (r"\b(?:b\.?\s*com|bachelor\s+of\s+commerce)(?:\s+(?:in\s+)?[a-z\s,&]{2,40})?", 3.0),
        (r"\b(?:m\.?\s*com|master\s+of\s+commerce|mba|master\s+of\s+business\s+administration)\b", 2.0),
        (r"\b(?:chartered\s+accountant|cpa\b|acca\b|cfa\b)\b", 3.0),
    ]
    for line in edu_lines or lines_to_scan[:25]:
        for pat, dur in general_degree_patterns:
            m = re.search(pat, line, re.IGNORECASE)
            if m:
                title_clean = re.split(r"[,|–—\(\[]|\b(?:at|from|university|college|institute|cgpa|gpa|20\d\d|19\d\d)\b", m.group(0), maxsplit=1, flags=re.IGNORECASE)[0].strip()
                if len(title_clean) >= 3:
                    _add_qual(title_clean, dur, False, m.group(0), line)

    return qualifications


def _classify_profession(
    raw_text: str,
    sections: Dict[str, List[str]],
    qualifications: List[Dict[str, Any]],
) -> Tuple[str, str, List[str], bool]:
    """
    Identify the candidate's genuine domain before running any specialized extraction.
    Returns (profession, confidence, evidence_list, requires_confirmation).
    Never guesses Registered Nurse without positive clinical/nursing evidence.
    """
    lower = raw_text.lower()
    non_project_text = "\n".join(
        sections["header"] + sections["summary"] + sections["education"] + sections["experience"] + sections["certifications"]
    ).lower()

    scores: Dict[str, int] = {p: 0 for p in CANONICAL_PROFESSIONS if p != "Unknown or Insufficient Information"}
    evidence: Dict[str, List[str]] = {p: [] for p in scores}

    def _add(prof: str, pts: int, reason: str):
        scores[prof] += pts
        if reason not in evidence[prof]:
            evidence[prof].append(reason)

    # Strong nursing degree & licensing signals
    if any(q["is_nursing_degree"] for q in qualifications):
        deg = next(q["degree_title"] for q in qualifications if q["is_nursing_degree"])
        _add("Registered Nurse", 6, f"Nursing degree detected: {deg}")

    for term in ("registered nurse", "staff nurse", "icu nurse", "critical care nurse", "emergency nurse", "er nurse", "charge nurse", "nursing officer", "pflegefachkraft"):
        if _has_term(lower, term):
            _add("Registered Nurse", 5, f"Role keyword: {term}")

    for pat, label in [
        (r"\bnmc\s*pin\b|nursing\s+and\s+midwifery\s+council", "Nursing council registration"),
        (r"indian\s+nursing\s+council|state\s+nursing\s+council", "Home nursing council"),
        (r"\bpassed\s*(?:nmc\s*)?cbt\b|\bnmc\s*cbt\b|\buk\s*osce\b", "Nursing licensing exam"),
    ]:
        if re.search(pat, lower):
            _add("Registered Nurse", 4, label)

    # Standalone "RN" ONLY counts when corroborated by clinical/nursing words (prevents React Native / other noise)
    if _has_term(lower, "rn") and any(_has_term(lower, c) for c in ("nursing", "nurse", "ward", "hospital", "bsn", "gnm", "nmc", "clinical", "patient", "icu")):
        _add("Registered Nurse", 3, "Abbreviation RN in clinical nursing context")

    # Doctor signals
    if any(q["degree_title"].startswith(("MBBS", "Doctor of Medicine")) for q in qualifications):
        _add("Doctor", 6, "Medical qualification (MBBS/MD) detected")
    for term in ("resident physician", "junior doctor", "senior resident", "medical officer", "attending physician", "general practitioner", "hospitalist", "surgeon", "mbbs", "usmle", "plab"):
        if _has_term(lower, term):
            _add("Doctor", 5, f"Medical role/credential: {term}")

    # Pharmacist signals
    if any("Pharm" in q["degree_title"] for q in qualifications):
        _add("Pharmacist", 6, "Pharmacy degree detected")
    for term in ("registered pharmacist", "clinical pharmacist", "hospital pharmacist", "community pharmacist", "pharmd", "b.pharm", "m.pharm", "gphc", "pharmacy council"):
        if _has_term(lower, term):
            _add("Pharmacist", 5, f"Pharmacy cue: {term}")

    # Physiotherapist signals
    if any("Physiotherapy" in q["degree_title"] for q in qualifications):
        _add("Physiotherapist", 6, "Physiotherapy degree detected")
    for term in ("physiotherapist", "physical therapist", "musculoskeletal rehabilitation", "bpt", "mpt"):
        if _has_term(lower, term):
            _add("Physiotherapist", 5, f"Physiotherapy cue: {term}")

    # Laboratory Technician signals
    if any("Laboratory Technology" in q["degree_title"] for q in qualifications):
        _add("Laboratory Technician", 6, "Medical Laboratory qualification detected")
    for term in ("medical laboratory technologist", "medical lab technician", "laboratory technician", "clinical laboratory scientist", "phlebotomist", "bmlt", "dmlt"):
        if _has_term(lower, term):
            _add("Laboratory Technician", 5, f"Laboratory diagnostics cue: {term}")

    # Other Healthcare Professional signals (non-nurse clinical roles)
    for term in ("registered midwife", "midwife", "midwifery", "paramedic", "radiographer", "occupational therapist", "respiratory therapist", "speech therapist", "dietitian"):
        if _has_term(lower, term):
            _add("Other Healthcare Professional", 5, f"Clinical profession: {term}")

    # Engineering / Technology signals
    for q in qualifications:
        dlow = q["degree_title"].lower()
        if any(k in dlow for k in ("b.tech", "btech", "m.tech", "b.e", "artificial intelligence", "data science", "computer science", "computer applications", "software")):
            _add("Engineering / Technology", 6, f"Engineering/CS degree: {q['degree_title']}")

    tech_roles = ("software engineer", "software developer", "ai engineer", "ml engineer", "machine learning engineer", "data scientist", "data analyst", "full stack", "backend developer", "frontend developer", "devops engineer")
    for term in tech_roles:
        if _has_term(lower, term):
            _add("Engineering / Technology", 5, f"Engineering role: {term}")

    matched_tech_terms = [label for label, pat in TECHNICAL_SKILL_KEYWORDS if re.search(pat, lower)]
    if len(matched_tech_terms) >= 2:
        pts = 6 if len(matched_tech_terms) >= 4 else 4
        _add("Engineering / Technology", pts, f"Technical stack: {', '.join(matched_tech_terms[:4])}")
    elif len(matched_tech_terms) == 1:
        _add("Engineering / Technology", 2, f"Technical skill: {matched_tech_terms[0]}")

    # Check domain-neutral Academic Projects on healthcare data vs genuine Clinical Work
    # If Engineering signals are strong and there is ZERO nursing degree/registration/nursing job title,
    # clinical data keywords in tech projects (e.g. "hospital", "medical imaging", "ECG classification") remain Engineering / Technology!

    # Other Profession signals (Accounting, Finance, Business, Law, Teaching)
    for q in qualifications:
        dlow = q["degree_title"].lower()
        if any(k in dlow for k in ("b.com", "m.com", "chartered accountant", "cpa", "cfa", "acca", "mba", "commerce")):
            _add("Other Profession", 5, f"Business/Accounting qualification: {q['degree_title']}")

    for term in ("chartered accountant", "senior accountant", "staff accountant", "auditor", "tax consultant", "financial analyst", "bookkeeper", "statutory audit", "accounts payable", "accounts receivable", "balance sheet", "cpa", "acca"):
        if _has_term(lower, term):
            _add("Other Profession", 4, f"Business/finance role or skill: {term}")

    # Ambiguity / Insufficient Information gate
    alpha_words = re.findall(r"[A-Za-z]{2,}", raw_text)
    max_prof = max(scores, key=lambda k: scores[k])
    top_score = scores[max_prof]

    # Sort scores descending to check tie / low signal
    sorted_scores = sorted(scores.items(), key=lambda x: x[1], reverse=True)
    second_score = sorted_scores[1][1] if len(sorted_scores) > 1 else 0

    if len(alpha_words) < 10 or top_score < 3:
        return (
            "Unknown or Insufficient Information",
            "low",
            evidence.get(max_prof, []) or ["Insufficient explicit degree, role title, or domain evidence."],
            True,
        )

    # Check ambiguous abbreviation tie without strong corroboration
    if top_score < 5 and second_score >= top_score - 1 and second_score > 0:
        return (
            "Unknown or Insufficient Information",
            "low",
            ["Conflicting or ambiguous abbreviations detected without a full confirmed degree or role."],
            True,
        )

    # Guard against healthcare-software engineers getting pushed into Healthcare by project vocabulary alone
    if max_prof in HEALTHCARE_PROFESSIONS and scores["Engineering / Technology"] >= 6 and top_score <= 5:
        if not any(q["is_nursing_degree"] for q in qualifications) and not any(
            q["degree_title"].startswith(("MBBS", "Doctor of Medicine", "B.Pharm", "PharmD", "BPT")) for q in qualifications
        ):
            return (
                "Engineering / Technology",
                "high",
                evidence["Engineering / Technology"],
                False,
            )

    confidence = "high" if top_score >= 6 else "medium"
    return max_prof, confidence, evidence[max_prof], confidence == "low"


def _clean_is_non_org(candidate: str, name_tokens: set[str]) -> bool:
    s = candidate.strip(" ,.;:|•-()[]")
    low = s.lower()
    if len(s) < 3 or len(s) > 110:
        return True
    if low in _NON_ORG_EXACT:
        return True
    if any(sub in low for sub in _NON_ORG_SUBSTRINGS):
        return True
    if "@" in s or re.search(r"^\+?\d[\d\s\-]{5,}$", s):
        return True
    words = [w.lower().strip(".,") for w in s.split()]
    if words and all(w in name_tokens for w in words if len(w) > 1):
        return True
    if name_tokens and len(words) <= 3 and any(w in name_tokens for w in words if len(w) > 3):
        return True
    return False


def _extract_institutions_and_employers(
    sections: Dict[str, List[str]],
    candidate_name: str,
    nlp_doc,
    profession: str,
) -> Tuple[List[str], List[str]]:
    """Extract clean Institutions (universities/colleges) and Employers/Organizations without leaking skills, degrees, or user names."""
    name_tokens = {tok.lower().strip(".,") for tok in candidate_name.split() if len(tok) > 1}
    institutions: List[str] = []
    employers: List[str] = []

    def _add_inst(val: str):
        v = re.split(r"[|]|\b(?:cgpa|gpa|20\d\d|19\d\d)\b", val, maxsplit=1, flags=re.IGNORECASE)[0].strip(" ,.;:-")
        if not _clean_is_non_org(v, name_tokens) and v not in institutions:
            institutions.append(v)

    def _add_emp(val: str):
        v = re.split(r"[|]|\b(?:20\d\d|19\d\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|present)\b", val, maxsplit=1, flags=re.IGNORECASE)[0].strip(" ,.;:-")
        if not _clean_is_non_org(v, name_tokens) and v not in institutions and v not in employers:
            employers.append(v)

    # 1. Inspect Education lines strictly for universities/colleges
    for line in sections["education"]:
        parts = [p.strip() for p in re.split(r"[,–—\-|]", line) if p.strip()]
        for p in parts:
            if any(iw in p.lower() for iw in _INSTITUTION_WORDS):
                _add_inst(p)

    # 2. Inspect Experience / Summary lines ONLY (never Projects, Header, or Skills!) for employer organizations
    exp_lines = sections["experience"] + sections["summary"]
    for line in exp_lines:
        # Handle patterns like "Role at Employer", "Role — Employer", or explicit hospital/company suffix
        at_match = re.search(r"\b(?:at|with)\s+([A-Z][A-Za-z0-9&'.\-\s]{2,70})", line)
        if at_match:
            seg = at_match.group(1).strip()
            if any(suf in seg.lower() for suf in _EMPLOYER_SUFFIXES) or len(seg.split()) >= 2:
                _add_emp(seg)
        for part in re.split(r"[|–—]|,(?=\s*[A-Z])", line):
            p = part.strip()
            if any(iw in p.lower() for iw in _INSTITUTION_WORDS):
                _add_inst(p)
            elif any(_has_term(p, suf) for suf in _EMPLOYER_SUFFIXES):
                _add_emp(p)

    # 3. Filtered spaCy ORG check ONLY over non-header / non-project / non-skill text
    safe_org_text = "\n".join(sections["education"] + sections["experience"] + sections["summary"])
    if safe_org_text.strip():
        nlp = get_nlp()
        safe_doc = nlp(safe_org_text[:15000])
        for ent in safe_doc.ents:
            if ent.label_ != "ORG":
                continue
            cand = ent.text.strip()
            if _clean_is_non_org(cand, name_tokens):
                continue
            low = cand.lower()
            if any(iw in low for iw in _INSTITUTION_WORDS):
                _add_inst(cand)
            elif any(_has_term(low, suf) for suf in _EMPLOYER_SUFFIXES):
                _add_emp(cand)

    # Note: for non-healthcare resumes, ensure nursing hospital suffixes weren't fabricated
    return institutions[:6], employers[:8]


def _extract_experience_and_projects(
    raw_text: str,
    sections: Dict[str, List[str]],
    profession: str,
) -> Tuple[Optional[float], str, List[Dict[str, Any]], List[str]]:
    """
    Separate actual work experience from academic/personal projects.
    Distinguishes experience not specified (None) from stated 0 years / Fresher (0.0).
    """
    exp_text = "\n".join(sections["experience"] + sections["summary"]).lower()
    search_text = exp_text if exp_text.strip() else raw_text.lower()
    # Strip project bullets when no explicit experience header exists so project durations don't inflate years_experience
    if sections["projects"] and not sections["experience"]:
        proj_block = "\n".join(sections["projects"]).lower()
        search_text = raw_text.lower().replace(proj_block, "")

    explicit_zero = bool(
        re.search(r"\b(?:0(?:\.0)?\s*(?:years?|yrs?)\s*(?:of\s*)?(?:work|clinical|nursing)?\s*experience|fresher|fresh\s+(?:nursing\s+)?graduate|entry[\s-]?level\s+graduate)\b", search_text)
    )

    years_matches = re.findall(
        r"(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\s*(?:of\s*)?(?:clinical|nursing|icu|hospital|medical|pharmacy|software|engineering|industry|work|professional)?\s*experience",
        search_text,
    )
    if not years_matches:
        years_matches = re.findall(r"experience\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)", search_text)

    years_exp: Optional[float] = None
    exp_status = "not_specified"

    if years_matches:
        val = min(max(float(y) for y in years_matches), 45.0)
        years_exp = val
        exp_status = "none_stated" if val == 0.0 else "specified"
    elif explicit_zero:
        years_exp = 0.0
        exp_status = "none_stated"

    work_entries: List[Dict[str, Any]] = []
    for line in sections["experience"]:
        if len(line) < 5 or line.startswith(("-", "•")) and len(line) > 120:
            continue
        is_clin = profession in HEALTHCARE_PROFESSIONS and any(
            _has_term(line, k) for k in ("hospital", "clinic", "nhs", "trust", "nurse", "doctor", "physician", "pharmacist", "ward", "icu", "medical")
        )
        work_entries.append({"summary": line[:180], "is_clinical": is_clin})
        if len(work_entries) >= 6:
            break

    # If experience section had date spans like 2020-2023 and years_exp still None:
    if years_exp is None and sections["experience"]:
        yr_spans = re.findall(r"\b(20[0-2]\d)\s*(?:-|–|to)\s*(20[0-2]\d|present|current)\b", exp_text)
        total_span = 0.0
        for s_y, e_y in yr_spans:
            start_val = int(s_y)
            end_val = 2026 if e_y in {"present", "current"} else int(e_y)
            if end_val >= start_val:
                total_span += max(0.5, float(end_val - start_val))
        if total_span > 0:
            years_exp = min(total_span, 45.0)
            exp_status = "specified"

    projects = [line[:180] for line in sections["projects"][:6]]
    return years_exp, exp_status, work_entries, projects


def _extract_skills_separated(
    raw_text: str,
    sections: Dict[str, List[str]],
    profession: str,
) -> Tuple[List[str], List[str], List[str]]:
    """
    Extract Technical, General, and Clinical skills independently.
    Clinical skills NEVER trigger from non-healthcare resumes or engineering phrases (e.g. 'system monitoring', 'U-Net medical imaging').
    """
    lower = raw_text.lower()
    tech_skills: List[str] = [label for label, pat in TECHNICAL_SKILL_KEYWORDS if re.search(pat, lower)]
    general_skills: List[str] = [label for label, pat in GENERAL_SKILL_KEYWORDS if re.search(pat, lower)]

    clinical_skills: List[str] = []
    if profession in HEALTHCARE_PROFESSIONS:
        # Exclude project bullets when extracting clinical bedside competencies
        clinical_scope_lines = [
            l for l in (sections["header"] + sections["summary"] + sections["experience"] + sections["skills"] + sections["certifications"] + sections["other"])
        ]
        clinical_scope = "\n".join(clinical_scope_lines) if clinical_scope_lines else raw_text

        # Mask unambiguous ML/tech signal phrases before matching clinical telemetry/monitoring
        masked_scope = re.sub(
            r"\b(?:system monitoring|model monitoring|anomaly detection|object detection|ecg classification|medical image segmentation|mri segmentation|telemetry pipeline)\b",
            " ",
            clinical_scope,
            flags=re.IGNORECASE,
        )

        for canonical, aliases in SKILL_SYNONYMS.items():
            if any(_has_term(masked_scope, alias) for alias in aliases):
                clinical_skills.append(canonical)

    return clinical_skills, tech_skills, general_skills


def _detect_clinical_specialization(
    raw_text: str,
    sections: Dict[str, List[str]],
    profession: str,
) -> Tuple[str, List[str]]:
    """Assign nursing clinical specialisation ONLY for Registered Nurses with explicit specialty evidence."""
    if profession != "Registered Nurse":
        return "", []

    clinical_scope = "\n".join(
        sections["header"] + sections["summary"] + sections["experience"] + sections["skills"] + sections["certifications"] + sections["other"]
    )
    scope = clinical_scope if clinical_scope.strip() else raw_text
    detected: List[str] = []
    for spec_name, terms in SPECIALIZATIONS:
        if any(_has_term(scope, t) for t in terms):
            detected.append(spec_name)
    if detected:
        return detected[0], detected
    return "", []


def parse_resume_text(raw_text: str) -> Dict[str, Any]:
    """Extract domain-aware resume information with strict separation of clinical vs technical evidence."""
    lower = raw_text.lower()
    nlp = get_nlp()
    doc = nlp(raw_text[:25000])

    sections = _split_sections(raw_text)
    candidate_name = _extract_candidate_name(sections["header"], doc)
    qualifications = _extract_qualifications_all_domains(raw_text, sections["education"])
    nursing_qualifications = [q for q in qualifications if q.get("is_nursing_degree")]

    profession, confidence, profession_evidence, requires_confirmation = _classify_profession(
        raw_text, sections, qualifications
    )
    domain_supported = profession == "Registered Nurse"

    clinical_skills, technical_skills, general_skills = _extract_skills_separated(raw_text, sections, profession)
    primary_spec, detected_specs = _detect_clinical_specialization(raw_text, sections, profession)

    years_exp, exp_status, work_entries, projects = _extract_experience_and_projects(raw_text, sections, profession)
    institutions, clean_employers = _extract_institutions_and_employers(sections, candidate_name, doc, profession)

    # Certifications: clinical certs ONLY if healthcare or explicit unambiguous full clinical certification phrasing
    clinical_certs: List[str] = []
    other_certs: List[str] = []
    for cert_pat, cert_label in [
        (r"(?<![a-z0-9])bls(?![a-z0-9])|basic life support", "Basic Life Support (BLS)"),
        (r"(?<![a-z0-9])acls(?![a-z0-9])|advanced cardiac life support", "Advanced Cardiac Life Support (ACLS)"),
        (r"(?<![a-z0-9])pals(?![a-z0-9])|pediatric advanced life support", "Pediatric Advanced Life Support (PALS)"),
        (r"(?<![a-z0-9])tncc(?![a-z0-9])|trauma nursing core course", "Trauma Nursing Core Course (TNCC)"),
        (r"(?<![a-z0-9])ccrn(?![a-z0-9])", "Critical Care Registered Nurse (CCRN)"),
        (r"(?<![a-z0-9])dataflow(?![a-z0-9])|primary source verification", "DataFlow Primary Source Verification"),
    ]:
        if re.search(cert_pat, lower) and profession in HEALTHCARE_PROFESSIONS:
            clinical_certs.append(cert_label)

    for cert_pat, cert_label in [
        (r"\baws\s+certified\b", "AWS Certification"),
        (r"\btensorflow\s+developer\b", "TensorFlow Developer Certificate"),
        (r"\bgoogle\s+data\s+analytics\b", "Google Data Analytics"),
        (r"\bmicrosoft\s+certified\b", "Microsoft Certification"),
    ]:
        if re.search(cert_pat, lower):
            other_certs.append(cert_label)

    # Language Proficiency (explicit test names/bands only)
    language_proficiency: Dict[str, Any] = {}
    ielts_match = re.search(r"\bielts\b[^\d]{0,25}(\d\.\d|\d)", lower)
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
    oet_match = re.search(r"\boet\b[^\w]{0,20}(grade\s*[abc]\+?|b\b|c\+|a\b)", lower)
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
    german_match = re.search(r"(?:german|deutsch|goethe|telc)\b[^\w]{0,25}(a1|a2|b1|b2|c1|c2)\b", lower)
    if german_match:
        language_proficiency["German_CEFR"] = german_match.group(1).upper()

    # Clinical Registrations & Licensing Exams (healthcare domains only)
    registrations: List[str] = []
    exams_detected: Dict[str, bool] = {}
    if profession in HEALTHCARE_PROFESSIONS:
        for pat, label in [
            (r"\bnmc\s*pin\b|registered with nmc", "UK NMC PIN"),
            (r"\bdha\b.*(?:license|eligible|eligibility)", "UAE DHA License / Eligibility"),
            (r"(?:\bdoh\b|\bhaad\b).*(?:license|eligible)", "UAE DoH Abu Dhabi License"),
            (r"\bmohap\b.*(?:license|eligible)", "UAE MOHAP License"),
            (r"good standing|certificate of good standing|\bcgs\b", "Certificate of Good Standing"),
            (r"indian nursing council|\binc\b.*nursing|state nursing council|nursing and midwifery council", "Home Country Nursing Registration"),
        ]:
            if re.search(pat, lower):
                registrations.append(label)

        if re.search(r"\b(?:nmc\s*)?cbt\b.*?(?:passed|cleared|completed)|passed\s*(?:nmc\s*)?cbt", lower):
            exams_detected["UK_CBT"] = True
        if re.search(r"\bosce\b.*?(?:passed|cleared|completed)|passed\s*osce", lower):
            exams_detected["UK_OSCE"] = True
        if re.search(r"\bprometric\b.*?(?:passed|cleared)|passed\s*prometric", lower):
            exams_detected["UAE_PROMETRIC"] = True

    clinical_facilities = (
        [e for e in clean_employers if any(_has_term(e, h) for h in ("hospital", "clinic", "nhs", "trust", "medical", "nursing", "health", "pharmacy", "diagnostics"))]
        if profession in HEALTHCARE_PROFESSIONS
        else []
    )

    # Human-friendly analysis summary message
    if profession == "Registered Nurse":
        user_message = (
            f"Your resume was successfully analysed. Detected profession: Registered Nurse"
            + (f" ({primary_spec})." if primary_spec else ".")
        )
    elif profession in HEALTHCARE_PROFESSIONS:
        user_message = (
            f"Your resume was successfully analysed. Detected profession: {profession}. "
            "No nursing qualifications were found in your resume. "
            "Our personalised healthcare career planning currently supports Registered Nurses. You can still explore available job opportunities."
        )
    elif profession == "Unknown or Insufficient Information":
        user_message = (
            "Your resume was analysed, but there was insufficient clear information to automatically identify your profession. "
            "Please select and confirm your profession below before saving."
        )
    else:
        user_message = (
            f"Your resume was successfully analysed. Detected profession: {profession}. "
            "No nursing qualifications were found in your resume. "
            "Our personalised healthcare career planning currently supports Registered Nurses. You can still explore available job opportunities."
        )

    return {
        "verification_status": "unverified_extracted",
        "requires_user_review": True,
        "requires_profession_confirmation": requires_confirmation,
        "disclaimer": (
            "Extracted automatically from your PDF resume. Please review and confirm all fields; "
            "extracted details are not treated as externally verified credentials."
        ),
        "user_message": user_message,
        "candidate_name": candidate_name,
        "profession": profession,
        "profession_confidence": confidence,
        "profession_evidence": profession_evidence,
        "domain_supported_for_licensing": domain_supported,
        "specialization": primary_spec,
        "specializations": detected_specs,
        "years_experience": years_exp,
        "experience_status": exp_status,
        "qualifications": qualifications,
        "nursing_qualifications": nursing_qualifications,
        "institutions": institutions,
        "work_experience_entries": work_entries,
        "projects": projects,
        "skills": clinical_skills,
        "clinical_skills": clinical_skills,
        "technical_skills": technical_skills,
        "general_skills": general_skills,
        "certifications": clinical_certs,
        "other_certifications": other_certs,
        "language_proficiency": language_proficiency,
        "registrations": registrations,
        "exams_detected": exams_detected,
        "detected_organizations": clinical_facilities if profession in HEALTHCARE_PROFESSIONS else clean_employers,
        "employers": clean_employers,
        "clinical_facilities": clinical_facilities,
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
