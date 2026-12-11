from datetime import datetime, timedelta, timezone
import json
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import LiveProviderState, LiveVacancy
from app.services.live_providers.adzuna import AdzunaProvider
from app.services.live_providers.arbeitsagentur import BundesagenturProvider
from app.services.live_providers.base import BaseJobProvider, NormalizedExternalVacancy
from app.services.live_providers.jooble import JoobleProvider
from app.services.live_providers.nhs_jobs import NHSJobsProvider


def get_registered_providers() -> List[BaseJobProvider]:
    return [
        NHSJobsProvider(),
        AdzunaProvider(),
        JoobleProvider("UK"),
        JoobleProvider("DE"),
        JoobleProvider("AE"),
        BundesagenturProvider(),
    ]


def ensure_provider_states(
    db: Session,
    providers_override: Optional[List[BaseJobProvider]] = None,
) -> List[LiveProviderState]:
    providers = providers_override or get_registered_providers()
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    states: List[LiveProviderState] = []

    for p in providers:
        st = db.query(LiveProviderState).filter(LiveProviderState.provider_key == p.provider_key).first()
        configured = p.is_configured()
        if not st:
            st = LiveProviderState(
                provider_key=p.provider_key,
                display_name=p.display_name,
                country_coverage=p.country_coverage,
                is_configured=configured,
                is_enabled=configured,
                attribution_text=p.attribution_text,
                attribution_url=p.attribution_url,
                last_status="ready" if configured else "not_configured",
                daily_quota_limit=p.daily_quota_limit,
                quota_reset_date=today,
            )
            db.add(st)
            db.flush()
        else:
            st.display_name = p.display_name
            st.country_coverage = p.country_coverage
            st.is_configured = configured
            st.is_enabled = configured
            st.attribution_text = p.attribution_text
            st.attribution_url = p.attribution_url
            st.daily_quota_limit = p.daily_quota_limit
            if st.quota_reset_date != today:
                st.daily_requests_used = 0
                st.quota_reset_date = today
            if not configured and st.last_status != "not_configured":
                st.last_status = "not_configured"
        states.append(st)

    db.commit()
    return states


def expire_closed_vacancies(db: Session) -> int:
    """Mark vacancies whose advertised closing date is strictly in the past as expired."""
    today_iso = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    updated = 0
    active_rows = db.query(LiveVacancy).filter(LiveVacancy.status == "active").all()
    for row in active_rows:
        if row.closing_at and len(row.closing_at) >= 10 and row.closing_at[:10] < today_iso:
            row.status = "expired"
            updated += 1
    if updated:
        db.commit()
    return updated


def upsert_provider_vacancies(
    db: Session,
    provider_key: str,
    vacancies: List[NormalizedExternalVacancy],
    *,
    mark_missing_withdrawn: bool = False,
) -> Dict[str, int]:
    """
    Insert/update normalized vacancies cleanly using (provider, external_id) deduplication.
    Never marks cached vacancies withdrawn when a feed fails (mark_missing_withdrawn=False).
    """
    now = datetime.now(timezone.utc)
    inserted = 0
    updated = 0
    seen_ext_ids: set[str] = set()

    for v in vacancies:
        seen_ext_ids.add(v.external_id)
        c_hash = v.compute_hash()
        existing = (
            db.query(LiveVacancy)
            .filter(LiveVacancy.provider == provider_key, LiveVacancy.external_id == v.external_id)
            .first()
        )
        if existing:
            if existing.content_hash != c_hash or existing.status != "active":
                existing.title = v.title
                existing.healthcare_role = v.healthcare_role
                existing.specialty = v.specialty
                existing.employer_name = v.employer_name
                existing.country_iso = v.country_iso
                existing.country_name = v.country_name
                existing.jurisdiction_code = v.jurisdiction_code
                existing.city_region = v.city_region
                existing.description_excerpt = v.description_excerpt
                existing.required_skills_json = json.dumps(v.required_skills)
                existing.min_experience_years = v.min_experience_years
                existing.required_language = v.required_language
                existing.required_license = v.required_license
                existing.salary_display = v.salary_display
                existing.salary_min = v.salary_min
                existing.salary_max = v.salary_max
                existing.salary_currency = v.salary_currency
                existing.salary_period = v.salary_period
                existing.salary_is_provider_estimated = v.salary_is_provider_estimated
                existing.employment_type = v.employment_type
                existing.visa_sponsorship_status = v.visa_sponsorship_status
                existing.posted_at = v.posted_at
                existing.closing_at = v.closing_at
                existing.source_url = v.source_url
                existing.apply_url = v.apply_url
                existing.attribution_text = v.attribution_text
                existing.attribution_url = v.attribution_url
                existing.content_hash = c_hash
                existing.status = "active"
                updated += 1
            existing.last_seen_at = now
            existing.last_checked_at = now
        else:
            row = LiveVacancy(
                provider=provider_key,
                external_id=v.external_id,
                title=v.title,
                healthcare_role=v.healthcare_role,
                specialty=v.specialty,
                employer_name=v.employer_name,
                country_iso=v.country_iso,
                country_name=v.country_name,
                jurisdiction_code=v.jurisdiction_code,
                city_region=v.city_region,
                description_excerpt=v.description_excerpt,
                required_skills_json=json.dumps(v.required_skills),
                min_experience_years=v.min_experience_years,
                required_language=v.required_language,
                required_license=v.required_license,
                salary_display=v.salary_display,
                salary_min=v.salary_min,
                salary_max=v.salary_max,
                salary_currency=v.salary_currency,
                salary_period=v.salary_period,
                salary_is_provider_estimated=v.salary_is_provider_estimated,
                employment_type=v.employment_type,
                visa_sponsorship_status=v.visa_sponsorship_status,
                posted_at=v.posted_at,
                closing_at=v.closing_at,
                source_url=v.source_url,
                apply_url=v.apply_url,
                attribution_text=v.attribution_text,
                attribution_url=v.attribution_url,
                status="active",
                content_hash=c_hash,
                first_seen_at=now,
                last_seen_at=now,
                last_checked_at=now,
            )
            db.add(row)
            inserted += 1

    withdrawn = 0
    if mark_missing_withdrawn and seen_ext_ids:
        # Only mark vacancies withdrawn if this feed query ran cleanly AND returned active replacements
        stale_cutoff = now - timedelta(hours=max(12, get_settings().LIVE_SYNC_INTERVAL_HOURS * 2))
        prev_active = (
            db.query(LiveVacancy)
            .filter(LiveVacancy.provider == provider_key, LiveVacancy.status == "active")
            .all()
        )
        for item in prev_active:
            if item.external_id not in seen_ext_ids and item.last_seen_at < stale_cutoff:
                item.status = "withdrawn"
                withdrawn += 1

    db.commit()
    expire_closed_vacancies(db)
    return {"inserted": inserted, "updated": updated, "withdrawn": withdrawn}


def refresh_live_providers(
    db: Session,
    *,
    force: bool = False,
    provider_filter: Optional[str] = None,
    providers_override: Optional[List[BaseJobProvider]] = None,
) -> Dict[str, Any]:
    """
    Synchronize configured external providers respecting refresh cadence and API daily quotas.
    On failure, keeps existing cached vacancies intact and records error honestly.
    """
    settings = get_settings()
    ensure_provider_states(db, providers_override=providers_override)
    expire_closed_vacancies(db)

    providers = providers_override or get_registered_providers()
    now = datetime.now(timezone.utc)
    min_age = timedelta(hours=settings.LIVE_SYNC_INTERVAL_HOURS)
    today = now.strftime("%Y-%m-%d")

    summary: List[Dict[str, Any]] = []
    for p in providers:
        if provider_filter and p.provider_key != provider_filter:
            continue

        state = db.query(LiveProviderState).filter(LiveProviderState.provider_key == p.provider_key).first()
        if not state:
            continue

        if state.quota_reset_date != today:
            state.daily_requests_used = 0
            state.quota_reset_date = today

        if not p.is_configured():
            state.is_configured = False
            state.is_enabled = False
            state.last_status = "not_configured"
            state.active_count = (
                db.query(LiveVacancy)
                .filter(LiveVacancy.provider == p.provider_key, LiveVacancy.status == "active")
                .count()
            )
            db.commit()
            summary.append({"provider": p.provider_key, "status": "not_configured", "active_count": state.active_count})
            continue

        if (
            not force
            and state.last_success_at is not None
            and state.last_success_at.replace(tzinfo=timezone.utc) > (now - min_age)
            and state.active_count > 0
        ):
            summary.append(
                {
                    "provider": p.provider_key,
                    "status": "cached_within_interval",
                    "active_count": state.active_count,
                }
            )
            continue

        if state.daily_quota_limit is not None and state.daily_requests_used >= state.daily_quota_limit:
            state.last_status = "quota_reached"
            state.last_error = f"Daily quota limit ({state.daily_quota_limit}) reached; waits until 00:00 UTC."
            db.commit()
            summary.append({"provider": p.provider_key, "status": "quota_reached", "active_count": state.active_count})
            continue

        state.last_attempt_at = now
        max_pages = settings.NHS_JOBS_MAX_PAGES if p.provider_key == "nhs_jobs" else 1
        res = p.fetch_vacancies(max_pages=max_pages)
        state.daily_requests_used += res.requests_made

        if res.error and not res.vacancies:
            # Failure preserves previously cached jobs without closing them
            state.last_status = "error"
            state.last_error = res.error[:500]
            state.active_count = (
                db.query(LiveVacancy)
                .filter(LiveVacancy.provider == p.provider_key, LiveVacancy.status == "active")
                .count()
            )
            db.commit()
            summary.append(
                {
                    "provider": p.provider_key,
                    "status": "error",
                    "error": state.last_error,
                    "active_count": state.active_count,
                }
            )
            continue

        counts = upsert_provider_vacancies(
            db,
            p.provider_key,
            res.vacancies,
            mark_missing_withdrawn=(res.error is None),
        )
        state.last_success_at = now
        state.last_status = "partial_warning" if res.error else "ok"
        state.last_error = res.error[:500] if res.error else ""
        state.active_count = (
            db.query(LiveVacancy)
            .filter(LiveVacancy.provider == p.provider_key, LiveVacancy.status == "active")
            .count()
        )
        db.commit()
        summary.append(
            {
                "provider": p.provider_key,
                "status": state.last_status,
                "active_count": state.active_count,
                **counts,
            }
        )

    return {"synced_at": now.isoformat(), "providers": summary}
