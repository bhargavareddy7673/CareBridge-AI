from abc import ABC, abstractmethod
from dataclasses import dataclass, field
import hashlib
import html
import logging
import re
import time
from typing import Any, Callable, Dict, List, Optional
from urllib.parse import urlparse

import httpx

logger = logging.getLogger(__name__)

_TAG_RE = re.compile(r"<[^>]+>")
_WS_RE = re.compile(r"\s{2,}")
_EXP_RE = re.compile(
    r"(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:post[- ]?registration\s+|clinical\s+|nursing\s+|icu\s+|acute\s+)?experience",
    re.IGNORECASE,
)

SKILL_KEYWORDS: List[tuple[str, tuple[str, ...]]] = [
    ("Critical Care & ICU Monitoring", ("critical care", "icu", "intensive care", "itu", "hdu", "high dependency")),
    ("Mechanical Ventilation Management", ("ventilat", "airway management", "intubat")),
    ("Emergency & Triage Assessment", ("emergency", "triage", "a&e", "trauma", "urgent care")),
    ("Medication Administration & IV Therapy", ("medication", "iv therapy", "intravenous", "cannulation", "infusion")),
    ("Infection Prevention & Control", ("infection control", "infection prevention", "ipc", "aseptic")),
    ("Wound Care & Dressing", ("wound care", "tissue viability", "dressing")),
    ("Cardiac Telemetry & ECG Interpretation", ("cardiac", "telemetry", "ecg", "coronary care")),
    ("Perioperative & Surgical Assistance", ("theatre", "perioperative", "scrub", "anaesthetic", "recovery")),
    ("Pediatric & Neonatal Care", ("paediatric", "pediatric", "neonatal", "nicu", "picu", "children")),
    ("Geriatric & Long-Term Care", ("geriatric", "elderly", "frailty", "dementia", "older people")),
    ("Maternal & Obstetric Nursing", ("maternity", "obstetric", "midwife", "antenatal")),
    ("Oncology & Infusion Therapy", ("oncology", "cancer", "sact", "chemotherapy", "haematology")),
    ("Renal Dialysis Nursing", ("renal", "dialysis", "haemodialysis")),
    ("Mental Health & Psychiatric Care", ("mental health", "psychiatric", "camhs", "forensic")),
    ("Electronic Health Records (EHR)", ("electronic patient record", "epr", "ehr", "digital documentation")),
    ("Clinical Documentation & Handover (SBAR)", ("sbar", "handover", "clinical documentation")),
    ("Patient & Family Education", ("patient education", "family support", "self-management")),
    ("Basic Life Support (BLS)", ("basic life support", "bls")),
    ("Advanced Cardiac Life Support (ACLS)", ("acls", "als", "advanced life support")),
    ("Pediatric Advanced Life Support (PALS)", ("pals", "apls", "epals")),
    ("Sepsis Recognition & Escalation", ("sepsis", "news2", "deteriorating patient")),
    ("Arterial Blood Gas (ABG) Analysis", ("arterial blood gas", "abg")),
    ("Central Line & PICC Care", ("central line", "picc", "cvad")),
    ("Quality Improvement & Patient Safety", ("quality improvement", "patient safety", "audit", "clinical governance")),
]


def sanitize_plain_text(raw: str, max_len: int = 1600) -> str:
    """Decode HTML entities, remove markup tags cleanly, and strip unsafe control bytes."""
    if not raw:
        return ""
    unescaped = html.unescape(str(raw))
    no_tags = _TAG_RE.sub(" ", unescaped)
    clean = _WS_RE.sub(" ", no_tags).strip()
    if len(clean) > max_len:
        return clean[: max_len - 3].rstrip() + "..."
    return clean


def validate_http_url(url: str) -> str:
    """Permit only valid http(s) URLs to prevent javascript:/data: injection."""
    candidate = (url or "").strip()
    if not candidate:
        return ""
    parsed = urlparse(candidate)
    if parsed.scheme.lower() in {"http", "https"} and parsed.netloc:
        return candidate
    return ""


def extract_skills_from_text(text: str) -> List[str]:
    lowered = sanitize_plain_text(text, max_len=4000).lower()
    found: List[str] = []
    for canonical_name, terms in SKILL_KEYWORDS:
        if any(t in lowered for t in terms):
            found.append(canonical_name)
    return found[:8]


def extract_experience_years(text: str) -> Optional[float]:
    m = _EXP_RE.search(text or "")
    if not m:
        return None
    try:
        val = float(m.group(1))
        return val if 0.0 <= val <= 20.0 else None
    except ValueError:
        return None


def extract_visa_sponsorship_status(text: str) -> str:
    lowered = (text or "").lower()
    if any(
        phrase in lowered
        for phrase in [
            "does not provide sponsorship",
            "cannot offer sponsorship",
            "no visa sponsorship",
            "not eligible for sponsorship",
            "without visa sponsorship",
        ]
    ):
        return "not_offered"
    if any(
        phrase in lowered
        for phrase in [
            "certificate of sponsorship",
            "visa sponsorship available",
            "visa sponsorship considered",
            "offers sponsorship",
            "sponsorship available",
            "skilled worker visa",
            "will sponsor",
        ]
    ):
        return "confirmed"
    return "unknown"


def classify_healthcare_role(title: str) -> str:
    lowered = (title or "").lower()
    if any(k in lowered for k in ("nursing associate", "assistant practitioner")):
        return "Nursing Associate / Support"
    if any(k in lowered for k in ("doctor", "consultant", "registrar", "sho", "gp", "physician", "surgeon")):
        return "Doctor"
    if any(k in lowered for k in ("pharmacist", "pharmacy technician")):
        return "Pharmacist"
    if any(k in lowered for k in ("physiotherapist", "occupational therapist", "speech therapist")):
        return "Physiotherapist"
    if any(k in lowered for k in ("radiographer", "radiology", "sonographer")):
        return "Radiology Technician"
    if any(k in lowered for k in ("biomedical", "laboratory", "phlebotomist")):
        return "Laboratory Technician"
    if "midwife" in lowered:
        return "Midwife"
    if any(k in lowered for k in ("nurse", "sister", "matron", "pflegefach", "gesundheits- und krankenpfleger")):
        return "Registered Nurse"
    return "Other Allied Healthcare Professionals"


def classify_nursing_specialty(title: str, description: str) -> str:
    combined = f"{title} {description}".lower()
    if any(k in combined for k in ("icu", "intensive care", "critical care", "itu", "hdu", "intensivmedizin")):
        return "Critical Care & ICU Nursing"
    if any(k in combined for k in ("emergency", "a&e", "trauma", "urgent care", "triage")):
        return "Emergency & Trauma Nursing"
    if any(k in combined for k in ("paediatric", "pediatric", "neonatal", "nicu", "picu", "children")):
        return "Pediatric & Neonatal Nursing"
    if any(k in combined for k in ("theatre", "perioperative", "scrub", "anaesthetic", "endoscopy", "surgical")):
        return "Perioperative Nursing"
    if any(k in combined for k in ("oncology", "cancer", "sact", "chemotherapy", "haematology")):
        return "Oncology Nursing"
    if any(k in combined for k in ("cardiac", "cardiology", "telemetry", "coronary")):
        return "Cardiac & Telemetry Nursing"
    if any(k in combined for k in ("geriatric", "elderly", "dementia", "care home", "frailty", "older adult")):
        return "Geriatric Nursing"
    if any(k in combined for k in ("mental health", "psychiatric", "camhs", "community psychiatric")):
        return "Mental Health Nursing"
    if any(k in combined for k in ("community", "district nurse", "practice nurse", "primary care", "clinic")):
        return "Community & Primary Care Nursing"
    return "General Medical-Surgical Nursing"


def parse_salary_string(raw_salary: str, default_currency: str = "GBP") -> Dict[str, Any]:
    """Parse advertised salary ranges conservatively; unknown or non-salary text stays blank."""
    text = sanitize_plain_text(raw_salary, max_len=120)
    if not text or any(w in text.lower() for w in ("negotiable", "competitive", "unspecified", "varies", "depend", "tbc")):
        return {
            "salary_display": "",
            "salary_min": None,
            "salary_max": None,
            "salary_currency": None,
            "salary_period": None,
        }

    upper = text.upper()
    has_currency_token = any(tok in text or tok in upper for tok in ("£", "€", "$", "GBP", "EUR", "AED", "USD"))
    has_pay_period_token = any(tok in upper for tok in ("PER ANNUM", "PER YEAR", "PER HOUR", "PER MONTH", "P.A.", "/YR", "/HR", "SALARY"))
    nums = [float(n.replace(",", "")) for n in re.findall(r"\d[\d,]*(?:\.\d+)?", text)]
    if not nums or (not has_currency_token and not has_pay_period_token):
        return {
            "salary_display": "",
            "salary_min": None,
            "salary_max": None,
            "salary_currency": None,
            "salary_period": None,
        }

    currency = default_currency
    if "£" in text or "GBP" in upper:
        currency = "GBP"
    elif "€" in text or "EUR" in upper:
        currency = "EUR"
    elif "AED" in upper:
        currency = "AED"
    elif "$" in text or "USD" in upper:
        currency = "USD"

    period = "year"
    if any(k in upper for k in ("/HR", "PER HOUR", "AN HOUR", "HOURLY")):
        period = "hour"
    elif any(k in upper for k in ("/MO", "MONTH", "MONAT")):
        period = "month"

    s_min = nums[0] if nums else None
    s_max = nums[1] if len(nums) > 1 else s_min
    return {
        "salary_display": text,
        "salary_min": s_min,
        "salary_max": s_max,
        "salary_currency": currency if nums else None,
        "salary_period": period if nums else None,
    }


@dataclass
class NormalizedExternalVacancy:
    provider: str
    external_id: str
    title: str
    healthcare_role: str
    specialty: str
    employer_name: str
    country_iso: str
    country_name: str
    jurisdiction_code: str
    city_region: str
    description_excerpt: str
    required_skills: List[str] = field(default_factory=list)
    min_experience_years: Optional[float] = None
    required_language: str = ""
    required_license: str = ""
    salary_display: str = ""
    salary_min: Optional[float] = None
    salary_max: Optional[float] = None
    salary_currency: Optional[str] = None
    salary_period: Optional[str] = None
    salary_is_provider_estimated: bool = False
    employment_type: str = ""
    visa_sponsorship_status: str = "unknown"
    posted_at: Optional[str] = None
    closing_at: Optional[str] = None
    source_url: str = ""
    apply_url: str = ""
    attribution_text: str = ""
    attribution_url: str = ""

    def compute_hash(self) -> str:
        payload = "|".join([
            self.provider,
            self.external_id,
            self.title,
            self.employer_name,
            self.city_region,
            self.salary_display,
            self.closing_at or "",
        ])
        return hashlib.sha256(payload.encode("utf-8")).hexdigest()


@dataclass
class ProviderFetchResult:
    vacancies: List[NormalizedExternalVacancy]
    requests_made: int = 0
    error: Optional[str] = None


class BaseJobProvider(ABC):
    provider_key: str
    display_name: str
    country_coverage: str
    attribution_text: str
    attribution_url: str
    daily_quota_limit: Optional[int] = None

    @abstractmethod
    def is_configured(self) -> bool:
        """Return True only when required credentials/permissions and enable flag exist."""

    @abstractmethod
    def fetch_vacancies(
        self,
        *,
        max_pages: int = 3,
        http_client: Optional[httpx.Client] = None,
    ) -> ProviderFetchResult:
        """Retrieve and normalize active healthcare vacancies cleanly."""


def request_with_backoff(
    client: httpx.Client,
    method: str,
    url: str,
    *,
    retries: int = 2,
    sleep_fn: Callable[[float], None] = time.sleep,
    **kwargs: Any,
) -> httpx.Response:
    """Execute HTTP request with bounded exponential backoff on transient failures / 429s."""
    last_exc: Optional[Exception] = None
    for attempt in range(retries + 1):
        try:
            resp = client.request(method, url, **kwargs)
            if resp.status_code == 429 and attempt < retries:
                retry_after = float(resp.headers.get("Retry-After", "1") or "1")
                sleep_fn(min(retry_after, 3.0))
                continue
            if resp.status_code >= 500 and attempt < retries:
                sleep_fn(0.4 * (2**attempt))
                continue
            resp.raise_for_status()
            return resp
        except (httpx.TimeoutException, httpx.NetworkError, httpx.HTTPStatusError) as exc:
            last_exc = exc
            is_retryable_status = (
                isinstance(exc, httpx.HTTPStatusError)
                and exc.response is not None
                and exc.response.status_code in {429, 500, 502, 503, 504}
            )
            if attempt < retries and (isinstance(exc, (httpx.TimeoutException, httpx.NetworkError)) or is_retryable_status):
                sleep_fn(0.4 * (2**attempt))
                continue
            raise
    if last_exc:
        raise last_exc
    raise RuntimeError("Unexpected HTTP retry exit")
