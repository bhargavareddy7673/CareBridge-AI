from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import httpx
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Country
from app.models.live_vacancy import LiveProviderState
from app.services.live_providers.base import request_with_backoff

# Complete ISO-2 (CareBridge Country.iso_code) -> ISO-3 mapping for World Bank Open Data API v2.
ISO2_TO_ISO3: Dict[str, str] = {
    "AE": "ARE",
    "AF": "AFG",
    "AO": "AGO",
    "AU": "AUS",
    "BD": "BGD",
    "BF": "BFA",
    "BI": "BDI",
    "BJ": "BEN",
    "CA": "CAN",
    "CD": "COD",
    "CF": "CAF",
    "CG": "COG",
    "CI": "CIV",
    "CM": "CMR",
    "DE": "DEU",
    "DJ": "DJI",
    "EG": "EGY",
    "ER": "ERI",
    "ET": "ETH",
    "FM": "FSM",
    "GA": "GAB",
    "GB": "GBR",
    "GH": "GHA",
    "GM": "GMB",
    "GN": "GIN",
    "GQ": "GNQ",
    "GW": "GNB",
    "HT": "HTI",
    "IE": "IRL",
    "IN": "IND",
    "JO": "JOR",
    "KI": "KIR",
    "KM": "COM",
    "LA": "LAO",
    "LR": "LBR",
    "LS": "LSO",
    "MG": "MDG",
    "ML": "MLI",
    "MR": "MRT",
    "MW": "MWI",
    "MZ": "MOZ",
    "NE": "NER",
    "NG": "NGA",
    "NP": "NPL",
    "PG": "PNG",
    "PH": "PHL",
    "PK": "PAK",
    "RW": "RWA",
    "SB": "SLB",
    "SD": "SDN",
    "SG": "SGP",
    "SL": "SLE",
    "SN": "SEN",
    "SO": "SOM",
    "SS": "SSD",
    "TD": "TCD",
    "TG": "TGO",
    "TL": "TLS",
    "TV": "TUV",
    "TZ": "TZA",
    "UG": "UGA",
    "UK": "GBR",
    "US": "USA",
    "VU": "VUT",
    "WS": "WSM",
    "YE": "YEM",
    "ZM": "ZMB",
    "ZW": "ZWE",
}
ISO3_TO_ISO2_PRIMARY: Dict[str, str] = {v: k for k, v in ISO2_TO_ISO3.items() if k != "GB"}
ISO3_TO_ISO2_PRIMARY["GBR"] = "UK"

NURSES_INDICATOR = "SH.MED.NUMW.P3"  # Nurses and midwives (per 1,000 people)
PHYSICIANS_INDICATOR = "SH.MED.PHYS.ZS"  # Physicians (per 1,000 people)
UHC_INDICATOR = "SH.UHC.SRVS.CV.XD"  # UHC service coverage index (0-100)

WORLDBANK_PROVIDER_KEY = "worldbank_nhwa"
WORLDBANK_SOURCE_URL = "https://data.worldbank.org/indicator/SH.MED.NUMW.P3"
WORLDBANK_WORKFORCE_DISCLAIMER = (
    "National healthcare worker density indicators come from WHO National Health Workforce Accounts (NHWA) "
    "redistributed via the World Bank Open Data API. They describe national staffing supply and reporting years "
    "only—never real-time hospital job vacancies."
)


def parse_worldbank_indicator_payload(payload: Any, scale_factor: float = 1.0) -> Dict[str, Dict[str, Any]]:
    """
    Parse World Bank v2 indicator JSON `[metadata, rows]` into `{iso3: {"value": float, "year": int}}`,
    keeping the latest non-null observation year per country.
    """
    if not isinstance(payload, list) or len(payload) < 2 or not isinstance(payload[1], list):
        return {}
    latest_by_iso3: Dict[str, Dict[str, Any]] = {}
    for row in payload[1]:
        if not isinstance(row, dict):
            continue
        val = row.get("value")
        iso3 = str(row.get("countryiso3code") or "").strip().upper()
        year_raw = row.get("date")
        if val is None or not iso3 or not year_raw:
            continue
        try:
            year = int(str(year_raw).strip())
            numeric_val = round(float(val) * scale_factor, 1)
        except (TypeError, ValueError):
            continue
        existing = latest_by_iso3.get(iso3)
        if not existing or year > int(existing["year"]):
            latest_by_iso3[iso3] = {"value": numeric_val, "year": year}
    return latest_by_iso3


def _fetch_indicator_batched(client: httpx.Client, iso3_codes: List[str], indicator: str, scale_factor: float) -> Dict[str, Dict[str, Any]]:
    settings = get_settings()
    api_base = getattr(settings, "WORLDBANK_API_BASE", "https://api.worldbank.org/v2").rstrip("/")
    combined: Dict[str, Dict[str, Any]] = {}
    chunk_size = 24
    for idx in range(0, len(iso3_codes), chunk_size):
        chunk = iso3_codes[idx : idx + chunk_size]
        joined = ";".join(chunk)
        url = f"{api_base}/country/{joined}/indicator/{indicator}"
        resp = request_with_backoff(
            client,
            "GET",
            url,
            params={"format": "json", "date": "2018:2025", "per_page": 400},
            headers={"Accept": "application/json", "User-Agent": "CareBridge-AI/1.0 (Zero-Cost Academic Workforce Research)"},
        )
        if not resp or resp.status_code != 200:
            raise RuntimeError(f"World Bank API returned {resp.status_code if resp else 'no response'} for {indicator}")
        combined.update(parse_worldbank_indicator_payload(resp.json(), scale_factor=scale_factor))
    return combined


def _ensure_wb_provider_state(db: Session) -> LiveProviderState:
    settings = get_settings()
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    state = db.query(LiveProviderState).filter(LiveProviderState.provider_key == WORLDBANK_PROVIDER_KEY).first()
    if not state:
        state = LiveProviderState(
            provider_key=WORLDBANK_PROVIDER_KEY,
            display_name="World Bank Open Data / WHO NHWA",
            country_coverage="GLOBAL",
            is_configured=True,
            is_enabled=bool(settings.WORLDBANK_SYNC_ENABLED),
            attribution_text="WHO National Health Workforce Accounts (NHWA) via World Bank Open Data",
            attribution_url=WORLDBANK_SOURCE_URL,
            last_status="ready" if settings.WORLDBANK_SYNC_ENABLED else "disabled",
            daily_quota_limit=None,
            daily_requests_used=0,
            quota_reset_date=today,
            active_count=0,
            last_error="",
        )
        db.add(state)
        db.flush()
    return state


def sync_worldbank_workforce_stats(db: Session, force: bool = False) -> Dict[str, Any]:
    """
    Sync latest national nursing/midwifery density, physician density, and UHC coverage indicators
    from World Bank Open Data (WHO NHWA) into Country rows without fabricating missing observations.
    """
    settings = get_settings()
    state = _ensure_wb_provider_state(db)
    state.is_enabled = bool(settings.WORLDBANK_SYNC_ENABLED)
    now = datetime.now(timezone.utc)
    today = now.strftime("%Y-%m-%d")
    if state.quota_reset_date != today:
        state.daily_requests_used = 0
        state.quota_reset_date = today

    if not settings.WORLDBANK_SYNC_ENABLED:
        state.last_status = "disabled"
        db.commit()
        return {"provider": WORLDBANK_PROVIDER_KEY, "status": "disabled", "updated_countries": 0}

    if not force and state.last_success_at:
        last_ok = state.last_success_at
        if last_ok.tzinfo is None:
            last_ok = last_ok.replace(tzinfo=timezone.utc)
        if now - last_ok < timedelta(hours=24):
            return {
                "provider": WORLDBANK_PROVIDER_KEY,
                "status": "cached_fresh",
                "updated_countries": 0,
                "last_success_at": last_ok.isoformat(),
            }

    countries = db.query(Country).order_by(Country.iso_code.asc()).all()
    iso3_list = sorted({ISO2_TO_ISO3[c.iso_code] for c in countries if c.iso_code in ISO2_TO_ISO3})
    if not iso3_list:
        return {"provider": WORLDBANK_PROVIDER_KEY, "status": "no_countries", "updated_countries": 0}

    state.last_attempt_at = now
    try:
        with httpx.Client(timeout=settings.LIVE_HTTP_TIMEOUT_SECONDS, follow_redirects=True) as client:
            nurses = _fetch_indicator_batched(client, iso3_list, NURSES_INDICATOR, scale_factor=10.0)
            physicians = _fetch_indicator_batched(client, iso3_list, PHYSICIANS_INDICATOR, scale_factor=10.0)
            uhc = _fetch_indicator_batched(client, iso3_list, UHC_INDICATOR, scale_factor=1.0)
            state.daily_requests_used += 3 * max(1, (len(iso3_list) + 23) // 24)
    except Exception as exc:
        state.last_status = "error"
        state.last_error = f"World Bank / WHO NHWA sync unavailable: {type(exc).__name__}"
        db.commit()
        return {
            "provider": WORLDBANK_PROVIDER_KEY,
            "status": "failed",
            "updated_countries": 0,
            "error": state.last_error,
        }

    updated = 0
    for country in countries:
        iso3 = ISO2_TO_ISO3.get(country.iso_code)
        if not iso3:
            continue
        changed = False
        years: List[int] = []
        n_obs = nurses.get(iso3)
        if n_obs:
            country.workforce_density_per_10k = float(n_obs["value"])
            country.workforce_stats_year = int(n_obs["year"])
            years.append(int(n_obs["year"]))
            changed = True
        p_obs = physicians.get(iso3)
        if p_obs:
            country.physicians_per_10k = float(p_obs["value"])
            years.append(int(p_obs["year"]))
            changed = True
        u_obs = uhc.get(iso3)
        if u_obs:
            country.uhc_index = float(u_obs["value"])
            years.append(int(u_obs["year"]))
            changed = True
        if changed:
            ref_year = country.workforce_stats_year or (max(years) if years else None)
            if ref_year:
                country.workforce_source_label = f"World Bank Open Data / WHO NHWA ({ref_year})"
            country.data_source_url = WORLDBANK_SOURCE_URL
            updated += 1

    state.last_success_at = now
    state.last_status = "ok"
    state.last_error = ""
    state.active_count = updated
    db.commit()
    return {
        "provider": WORLDBANK_PROVIDER_KEY,
        "status": "synced",
        "updated_countries": updated,
        "last_success_at": now.isoformat(),
    }


def get_workforce_statistics(db: Session, iso_codes: Optional[List[str]] = None) -> Dict[str, Any]:
    """Return authoritative national workforce density metrics with source attribution and year clarity."""
    q = db.query(Country)
    if iso_codes:
        normalized = [code.strip().upper() for code in iso_codes if code.strip()]
        q = q.filter(Country.iso_code.in_(normalized))
    countries = q.order_by(Country.name.asc()).all()
    state = db.query(LiveProviderState).filter(LiveProviderState.provider_key == WORLDBANK_PROVIDER_KEY).first()

    priority_isos = ["UK", "DE", "AE", "IN", "PH", "NG", "GH"]
    items = []
    for c in countries:
        items.append(
            {
                "iso_code": c.iso_code,
                "name": c.name,
                "who_region": c.who_region,
                "nursing_midwifery_per_10k": c.workforce_density_per_10k,
                "physicians_per_10k": c.physicians_per_10k,
                "uhc_index": c.uhc_index,
                "latest_reporting_year": c.workforce_stats_year,
                "source_label": c.workforce_source_label or "WHO NHWA / CareBridge Reference Baseline",
                "source_url": c.data_source_url or WORLDBANK_SOURCE_URL,
                "who_safeguard_2023": bool(c.who_safeguard_2023),
                "who_safeguard_2026": bool(c.who_safeguard_2026),
                "is_priority_country": c.iso_code in priority_isos,
            }
        )

    items.sort(key=lambda r: (0 if r["is_priority_country"] else 1, priority_isos.index(r["iso_code"]) if r["iso_code"] in priority_isos else 999, r["name"]))
    return {
        "source_name": "WHO National Health Workforce Accounts (NHWA) via World Bank Open Data",
        "source_url": WORLDBANK_SOURCE_URL,
        "last_synced_at": state.last_success_at.isoformat() if state and state.last_success_at else None,
        "sync_status": state.last_status if state else "reference_baseline",
        "disclaimer": WORLDBANK_WORKFORCE_DISCLAIMER,
        "countries": items,
    }
