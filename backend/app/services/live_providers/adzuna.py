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
    request_with_backoff,
    sanitize_plain_text,
    validate_http_url,
)


class AdzunaProvider(BaseJobProvider):
    """
    Adzuna Job Search REST API adapter (UK 'gb' & Germany 'de').
    Terms: https://developer.adzuna.com/docs/terms_of_service
    Disabled automatically unless ADZUNA_APP_ID and ADZUNA_APP_KEY are configured.
    Free-tier evaluation terms require visible Adzuna attribution and redirect_url clickthrough.
    """

    provider_key = "adzuna"
    display_name = "Adzuna Healthcare Search API (UK & Germany)"
    country_coverage = "United Kingdom, Germany"
    attribution_text = "Powered by Adzuna"
    attribution_url = "https://www.adzuna.co.uk"

    COUNTRY_CONFIGS = [
        ("gb", "UK", "United Kingdom", "UK-NMC", "GBP", "registered nurse"),
        ("de", "DE", "Germany", "DE-FED", "EUR", "pflegefachkraft"),
    ]

    @property
    def daily_quota_limit(self) -> int:
        return get_settings().ADZUNA_DAILY_QUOTA

    def is_configured(self) -> bool:
        s = get_settings()
        return bool(s.ADZUNA_APP_ID.strip() and s.ADZUNA_APP_KEY.strip())

    def parse_json_payload(
        self,
        payload: dict,
        *,
        country_iso: str,
        country_name: str,
        jurisdiction_code: str,
        currency: str,
    ) -> List[NormalizedExternalVacancy]:
        items: List[NormalizedExternalVacancy] = []
        for raw in payload.get("results", []):
            ext_id = str(raw.get("id") or "").strip()
            title = sanitize_plain_text(raw.get("title") or "", max_len=240)
            url = validate_http_url(raw.get("redirect_url") or "")
            if not ext_id or not title or not url:
                continue

            desc = sanitize_plain_text(raw.get("description") or "", max_len=1000)
            employer = sanitize_plain_text((raw.get("company") or {}).get("display_name") or "Healthcare Employer", max_len=180)
            city = sanitize_plain_text((raw.get("location") or {}).get("display_name") or country_name, max_len=140)
            contract_time = sanitize_plain_text(raw.get("contract_type") or raw.get("contract_time") or "", max_len=50)

            s_min = raw.get("salary_min")
            s_max = raw.get("salary_max")
            is_predicted = str(raw.get("salary_is_predicted") or "0") == "1"
            salary_display = ""
            if s_min is not None and s_max is not None:
                salary_display = (
                    f"{currency} {float(s_min):,.0f} - {float(s_max):,.0f} / year"
                    if float(s_min) != float(s_max)
                    else f"{currency} {float(s_min):,.0f} / year"
                )
            elif s_min is not None:
                salary_display = f"{currency} {float(s_min):,.0f} / year"

            role = classify_healthcare_role(title)
            specialty = classify_nursing_specialty(title, desc) if role == "Registered Nurse" else "Allied / Clinical Care"
            items.append(
                NormalizedExternalVacancy(
                    provider=self.provider_key,
                    external_id=f"{country_iso}:{ext_id}",
                    title=title,
                    healthcare_role=role,
                    specialty=specialty,
                    employer_name=employer,
                    country_iso=country_iso,
                    country_name=country_name,
                    jurisdiction_code=jurisdiction_code,
                    city_region=city,
                    description_excerpt=desc,
                    required_skills=extract_skills_from_text(f"{title} {desc}"),
                    min_experience_years=extract_experience_years(desc),
                    required_language="",
                    required_license="",
                    salary_display=salary_display,
                    salary_min=float(s_min) if s_min is not None else None,
                    salary_max=float(s_max) if s_max is not None else None,
                    salary_currency=currency if salary_display else None,
                    salary_period="year" if salary_display else None,
                    salary_is_provider_estimated=is_predicted,
                    employment_type=contract_time,
                    visa_sponsorship_status=extract_visa_sponsorship_status(f"{title} {desc}"),
                    posted_at=raw.get("created"),
                    closing_at=None,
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
        max_pages: int = 1,
        http_client: Optional[httpx.Client] = None,
    ) -> ProviderFetchResult:
        if not self.is_configured():
            return ProviderFetchResult(vacancies=[], requests_made=0, error="Adzuna API credentials not configured.")

        settings = get_settings()
        collected: Dict[str, NormalizedExternalVacancy] = {}
        req_count = 0
        own_client = http_client is None
        client = http_client or httpx.Client(timeout=settings.LIVE_HTTP_TIMEOUT_SECONDS)

        try:
            for az_code, iso, cname, jur, curr, kw in self.COUNTRY_CONFIGS:
                for page in range(1, max(1, min(max_pages, 2)) + 1):
                    url = f"https://api.adzuna.com/v1/api/jobs/{az_code}/search/{page}"
                    resp = request_with_backoff(
                        client,
                        "GET",
                        url,
                        params={
                            "app_id": settings.ADZUNA_APP_ID,
                            "app_key": settings.ADZUNA_APP_KEY,
                            "results_per_page": 20,
                            "what": kw,
                        },
                    )
                    req_count += 1
                    for v in self.parse_json_payload(
                        resp.json(),
                        country_iso=iso,
                        country_name=cname,
                        jurisdiction_code=jur,
                        currency=curr,
                    ):
                        collected[v.external_id] = v
            return ProviderFetchResult(vacancies=list(collected.values()), requests_made=req_count)
        except Exception as exc:
            return ProviderFetchResult(
                vacancies=list(collected.values()),
                requests_made=req_count,
                error=f"Adzuna API sync error: {exc}",
            )
        finally:
            if own_client:
                client.close()
