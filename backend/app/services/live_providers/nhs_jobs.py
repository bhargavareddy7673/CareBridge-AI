from typing import Dict, List, Optional
import xml.etree.ElementTree as ET

import httpx

from app.core.config import get_settings
from app.services.live_providers.base import (
    BaseJobProvider,
    NormalizedExternalVacancy,
    ProviderFetchResult,
    classify_healthcare_role,
    classify_nursing_specialty,
    extract_experience_years,
    extract_skills_from_text,
    extract_visa_sponsorship_status,
    parse_salary_string,
    request_with_backoff,
    sanitize_plain_text,
    validate_http_url,
)


class NHSJobsProvider(BaseJobProvider):
    """
    Authorised UK NHS Jobs Self-Serve XML feed adapter.
    Documentation: https://www.nhsbsa.nhs.uk/about-nhs-jobs/nhs-jobs-integration-and-benefits
    Zero API key required; public self-serve syndication feed returning direct NHS Jobs advert URLs.
    """

    provider_key = "nhs_jobs"
    display_name = "NHS Jobs (UK Official XML Feed)"
    country_coverage = "United Kingdom"
    attribution_text = "Source: NHS Jobs (NHSBSA Self-Serve Feed)"
    attribution_url = "https://www.jobs.nhs.uk"
    daily_quota_limit = None

    SEARCH_KEYWORDS = (
        "Registered Nurse",
        "Critical Care Nurse",
        "Emergency Nurse",
        "Paediatric Nurse",
        "Theatre Nurse",
    )

    def is_configured(self) -> bool:
        settings = get_settings()
        if settings.is_production and not settings.ENABLE_PUBLIC_LIVE_FEED_REDISTRIBUTION:
            return False
        return bool(settings.NHS_JOBS_ENABLED and settings.NHS_JOBS_BASE_URL)

    def parse_xml_payload(self, xml_bytes: bytes | str) -> List[NormalizedExternalVacancy]:
        raw = xml_bytes.decode("utf-8", errors="replace") if isinstance(xml_bytes, bytes) else str(xml_bytes)
        # Reject DOCTYPE / ENTITY declarations safely (XXE defense)
        if "<!DOCTYPE" in raw.upper() or "<!ENTITY" in raw.upper():
            raise ValueError("Rejected unsafe XML document containing DOCTYPE or ENTITY declarations.")

        root = ET.fromstring(raw)
        items: List[NormalizedExternalVacancy] = []
        for elem in root.findall(".//vacancyDetails"):
            ext_id = sanitize_plain_text(elem.findtext("id") or elem.findtext("reference") or "", max_len=120)
            title = sanitize_plain_text(elem.findtext("title") or "", max_len=240)
            url = validate_http_url(elem.findtext("url") or "")
            if not ext_id or not title or not url:
                continue

            desc = sanitize_plain_text(elem.findtext("description") or "", max_len=1200)
            employer = sanitize_plain_text(elem.findtext("employer") or "NHS Employer", max_len=180)
            emp_type = sanitize_plain_text(elem.findtext("type") or "", max_len=60)
            raw_salary = elem.findtext("salary") or ""
            salary_info = parse_salary_string(raw_salary, default_currency="GBP")
            post_date = sanitize_plain_text(elem.findtext("postDate") or "", max_len=40) or None
            close_date = sanitize_plain_text(elem.findtext("closeDate") or "", max_len=40) or None

            locs = [
                sanitize_plain_text(loc.text or "", max_len=100)
                for loc in elem.findall("./locations/location")
                if loc.text and loc.text.strip()
            ]
            city_region = "; ".join(dict.fromkeys(locs))[:150] or "United Kingdom"

            role = classify_healthcare_role(title)
            specialty = classify_nursing_specialty(title, desc) if role == "Registered Nurse" else "Allied / Clinical Care"
            skills = extract_skills_from_text(f"{title} {desc}")
            exp_years = extract_experience_years(desc)
            visa_status = extract_visa_sponsorship_status(f"{title} {desc}")

            items.append(
                NormalizedExternalVacancy(
                    provider=self.provider_key,
                    external_id=ext_id,
                    title=title,
                    healthcare_role=role,
                    specialty=specialty,
                    employer_name=employer,
                    country_iso="UK",
                    country_name="United Kingdom",
                    jurisdiction_code="UK-NMC",
                    city_region=city_region,
                    description_excerpt=desc,
                    required_skills=skills,
                    min_experience_years=exp_years,
                    required_language="UK NMC English Standard (if overseas-trained)" if role == "Registered Nurse" else "",
                    required_license="Active UK NMC Registration" if role == "Registered Nurse" else "",
                    salary_display=salary_info["salary_display"],
                    salary_min=salary_info["salary_min"],
                    salary_max=salary_info["salary_max"],
                    salary_currency=salary_info["salary_currency"],
                    salary_period=salary_info["salary_period"],
                    salary_is_provider_estimated=False,
                    employment_type=emp_type,
                    visa_sponsorship_status=visa_status,
                    posted_at=post_date,
                    closing_at=close_date,
                    source_url=url,
                    apply_url=url,
                    attribution_text=self.attribution_text,
                    attribution_url=self.attribution_url,
                )
            )
        return items

    def fetch_vacancies(
        self,
        *,
        max_pages: int = 3,
        http_client: Optional[httpx.Client] = None,
    ) -> ProviderFetchResult:
        if not self.is_configured():
            return ProviderFetchResult(vacancies=[], requests_made=0, error="NHS Jobs feed disabled in settings.")

        settings = get_settings()
        base_url = settings.NHS_JOBS_BASE_URL
        seen: Dict[str, NormalizedExternalVacancy] = {}
        req_count = 0

        own_client = http_client is None
        client = http_client or httpx.Client(
            timeout=settings.LIVE_HTTP_TIMEOUT_SECONDS,
            headers={"User-Agent": "CareBridgeAI/1.0 (+https://carebridge.example; healthcare-career-discovery)"},
            follow_redirects=True,
        )
        try:
            pages_to_fetch = max(1, min(max_pages, len(self.SEARCH_KEYWORDS)))
            for idx, kw in enumerate(self.SEARCH_KEYWORDS[:pages_to_fetch]):
                resp = request_with_backoff(
                    client,
                    "GET",
                    base_url,
                    params={"keyword": kw, "page": 1 if idx > 0 else 1},
                )
                req_count += 1
                parsed = self.parse_xml_payload(resp.content)
                for item in parsed:
                    seen.setdefault(item.external_id, item)

            # Pull page 2 of Registered Nurse for broader UK regional diversity when max_pages >= 2
            if max_pages >= 2:
                resp_p2 = request_with_backoff(
                    client,
                    "GET",
                    base_url,
                    params={"keyword": "Registered Nurse", "page": 2},
                )
                req_count += 1
                for item in self.parse_xml_payload(resp_p2.content):
                    seen.setdefault(item.external_id, item)

            return ProviderFetchResult(vacancies=list(seen.values()), requests_made=req_count)
        except Exception as exc:
            return ProviderFetchResult(
                vacancies=list(seen.values()),
                requests_made=req_count,
                error=f"NHS Jobs feed sync error: {exc}",
            )
        finally:
            if own_client:
                client.close()
