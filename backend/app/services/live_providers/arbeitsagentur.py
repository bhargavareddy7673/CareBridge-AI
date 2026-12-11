from typing import Dict, List, Optional

import httpx

from app.core.config import get_settings
from app.services.live_providers.base import (
    BaseJobProvider,
    NormalizedExternalVacancy,
    ProviderFetchResult,
    classify_healthcare_role,
    classify_nursing_specialty,
    extract_skills_from_text,
    extract_visa_sponsorship_status,
    request_with_backoff,
    sanitize_plain_text,
)


class BundesagenturProvider(BaseJobProvider):
    """
    Germany Federal Employment Agency (Bundesagentur für Arbeit) Jobsuche adapter.
    Direct unauthenticated automated queries to rest.arbeitsagentur.de return HTTP 403.
    This adapter stays disabled unless BA_JOBSUCHE_ENABLED=true and explicit API authorization is supplied.
    """

    provider_key = "arbeitsagentur"
    display_name = "Bundesagentur für Arbeit Jobsuche (Germany)"
    country_coverage = "Germany"
    attribution_text = "Source: Bundesagentur für Arbeit"
    attribution_url = "https://www.arbeitsagentur.de/jobsuche/"
    daily_quota_limit = 200

    def is_configured(self) -> bool:
        s = get_settings()
        return bool(s.BA_JOBSUCHE_ENABLED and s.BA_JOBSUCHE_API_KEY.strip())

    def parse_json_payload(self, payload: dict) -> List[NormalizedExternalVacancy]:
        items: List[NormalizedExternalVacancy] = []
        for raw in payload.get("stellenangebote", []):
            refnr = sanitize_plain_text(raw.get("refnr") or "", max_len=120)
            title = sanitize_plain_text(raw.get("titel") or raw.get("beruf") or "", max_len=240)
            if not refnr or not title:
                continue
            employer = sanitize_plain_text(raw.get("arbeitgeber") or "German Healthcare Employer", max_len=180)
            loc = raw.get("arbeitsort") or {}
            city = sanitize_plain_text(
                ", ".join(x for x in [loc.get("ort"), loc.get("region"), "Germany"] if x),
                max_len=140,
            )
            portal_url = f"https://www.arbeitsagentur.de/jobsuche/jobdetail/{refnr}"
            role = classify_healthcare_role(title)
            specialty = classify_nursing_specialty(title, title) if role == "Registered Nurse" else "Allied / Clinical Care"

            items.append(
                NormalizedExternalVacancy(
                    provider=self.provider_key,
                    external_id=refnr,
                    title=title,
                    healthcare_role=role,
                    specialty=specialty,
                    employer_name=employer,
                    country_iso="DE",
                    country_name="Germany",
                    jurisdiction_code="DE-FED",
                    city_region=city,
                    description_excerpt="",
                    required_skills=extract_skills_from_text(title),
                    min_experience_years=None,
                    required_language="German CEFR B2 (statutory recognition requirement)",
                    required_license="German Pflegefachkraft Recognition",
                    salary_display="",
                    visa_sponsorship_status=extract_visa_sponsorship_status(title),
                    posted_at=raw.get("aktuelleVeroeffentlichungsdatum"),
                    closing_at=None,
                    source_url=portal_url,
                    apply_url=portal_url,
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
            return ProviderFetchResult(
                vacancies=[],
                requests_made=0,
                error="Authorised BA Jobsuche credentials required (public unauthenticated calls return HTTP 403).",
            )

        settings = get_settings()
        collected: Dict[str, NormalizedExternalVacancy] = {}
        req_count = 0
        own_client = http_client is None
        client = http_client or httpx.Client(timeout=settings.LIVE_HTTP_TIMEOUT_SECONDS)

        try:
            url = "https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v4/jobs"
            resp = request_with_backoff(
                client,
                "GET",
                url,
                headers={"X-API-Key": settings.BA_JOBSUCHE_API_KEY},
                params={"was": "Pflegefachkraft", "size": 25, "page": 1},
            )
            req_count += 1
            for v in self.parse_json_payload(resp.json()):
                collected[v.external_id] = v
            return ProviderFetchResult(vacancies=list(collected.values()), requests_made=req_count)
        except Exception as exc:
            return ProviderFetchResult(
                vacancies=list(collected.values()),
                requests_made=req_count,
                error=f"Bundesagentur API unavailable: {exc}",
            )
        finally:
            if own_client:
                client.close()
