import hashlib
from typing import Dict, List, Optional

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


class JoobleProvider(BaseJobProvider):
    """
    Domain-specific Jooble REST API adapter supporting UK, Germany, or UAE when a valid country key is set.
    Free tier limit: 100 requests/day per country key resetting at 00:00 UTC.
    """

    def __init__(self, country_iso: str) -> None:
        self.country_iso = country_iso.upper()
        meta = {
            "UK": ("jooble_uk", "Jooble UK API", "United Kingdom", "UK-NMC", "https://uk.jooble.org", "GBP", "registered nurse"),
            "DE": ("jooble_de", "Jooble Germany API", "Germany", "DE-FED", "https://de.jooble.org", "EUR", "pflegefachkraft"),
            "AE": ("jooble_ae", "Jooble UAE API", "United Arab Emirates", "AE-DHA", "https://ae.jooble.org", "AED", "registered nurse"),
        }[self.country_iso]
        self.provider_key = meta[0]
        self.display_name = meta[1]
        self.country_coverage = meta[2]
        self.country_name = meta[2]
        self.jurisdiction_code = meta[3]
        self.base_origin = meta[4]
        self.default_currency = meta[5]
        self.default_keyword = meta[6]
        self.attribution_text = f"Source: {meta[1]}"
        self.attribution_url = f"{meta[4]}/api/about"

    @property
    def daily_quota_limit(self) -> int:
        return get_settings().JOOBLE_DAILY_QUOTA

    def _api_key(self) -> str:
        s = get_settings()
        return {
            "UK": s.JOOBLE_API_KEY_UK,
            "DE": s.JOOBLE_API_KEY_DE,
            "AE": s.JOOBLE_API_KEY_AE,
        }.get(self.country_iso, "").strip()

    def is_configured(self) -> bool:
        return bool(self._api_key())

    def parse_json_payload(self, payload: dict) -> List[NormalizedExternalVacancy]:
        items: List[NormalizedExternalVacancy] = []
        for raw in payload.get("jobs", []):
            link = validate_http_url(raw.get("link") or "")
            title = sanitize_plain_text(raw.get("title") or "", max_len=240)
            if not link or not title:
                continue
            ext_id = str(raw.get("id") or hashlib.sha256(link.encode("utf-8")).hexdigest()[:24])
            desc = sanitize_plain_text(raw.get("snippet") or "", max_len=1000)
            employer = sanitize_plain_text(raw.get("company") or "Healthcare Employer", max_len=180)
            city = sanitize_plain_text(raw.get("location") or self.country_name, max_len=140)
            sal = parse_salary_string(raw.get("salary") or "", default_currency=self.default_currency)
            role = classify_healthcare_role(title)
            specialty = classify_nursing_specialty(title, desc) if role == "Registered Nurse" else "Allied / Clinical Care"

            items.append(
                NormalizedExternalVacancy(
                    provider=self.provider_key,
                    external_id=ext_id,
                    title=title,
                    healthcare_role=role,
                    specialty=specialty,
                    employer_name=employer,
                    country_iso=self.country_iso,
                    country_name=self.country_name,
                    jurisdiction_code=self.jurisdiction_code,
                    city_region=city,
                    description_excerpt=desc,
                    required_skills=extract_skills_from_text(f"{title} {desc}"),
                    min_experience_years=extract_experience_years(desc),
                    salary_display=sal["salary_display"],
                    salary_min=sal["salary_min"],
                    salary_max=sal["salary_max"],
                    salary_currency=sal["salary_currency"],
                    salary_period=sal["salary_period"],
                    salary_is_provider_estimated=False,
                    employment_type=sanitize_plain_text(raw.get("type") or "", max_len=60),
                    visa_sponsorship_status=extract_visa_sponsorship_status(f"{title} {desc}"),
                    posted_at=raw.get("updated"),
                    closing_at=None,
                    source_url=link,
                    apply_url=link,
                    attribution_text=self.attribution_text,
                    attribution_url=self.attribution_url,
                )
            )
        return items

    def fetch_vacancies(
        self,
        *,
        max_pages: int = 1,
        http_client: Optional[httpx.Client] = None,
    ) -> ProviderFetchResult:
        api_key = self._api_key()
        if not api_key:
            return ProviderFetchResult(vacancies=[], requests_made=0, error=f"{self.display_name} key not configured.")

        settings = get_settings()
        collected: Dict[str, NormalizedExternalVacancy] = {}
        req_count = 0
        own_client = http_client is None
        client = http_client or httpx.Client(timeout=settings.LIVE_HTTP_TIMEOUT_SECONDS)

        try:
            url = f"{self.base_origin}/api/{api_key}"
            for page in range(1, max(1, min(max_pages, 2)) + 1):
                resp = request_with_backoff(
                    client,
                    "POST",
                    url,
                    json={"keywords": self.default_keyword, "page": page},
                )
                req_count += 1
                for v in self.parse_json_payload(resp.json()):
                    collected[v.external_id] = v
            return ProviderFetchResult(vacancies=list(collected.values()), requests_made=req_count)
        except Exception as exc:
            return ProviderFetchResult(
                vacancies=list(collected.values()),
                requests_made=req_count,
                error=f"{self.display_name} sync error: {exc}",
            )
        finally:
            if own_client:
                client.close()
