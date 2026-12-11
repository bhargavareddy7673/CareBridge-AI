from __future__ import annotations

from datetime import datetime, timedelta, timezone
import json
from typing import Any, Dict, List

import httpx

from app.models import Country, LiveProviderState, LiveVacancy, User
from app.services.live_providers.adzuna import AdzunaProvider
from app.services.live_providers.base import (
    NormalizedExternalVacancy,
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
from app.services.live_providers.jooble import JoobleProvider
from app.services.live_providers.nhs_jobs import NHSJobsProvider
from app.services.live_providers.sync_service import (
    ensure_provider_states,
    expire_closed_vacancies,
    refresh_live_providers,
    upsert_provider_vacancies,
)
from app.services.live_providers.worldbank_workforce import parse_worldbank_indicator_payload


SAMPLE_NHS_XML = """<?xml version="1.0" encoding="UTF-8"?>
<nhsJobs>
  <totalPages>1</totalPages>
  <vacancyDetails>
    <id>900111</id>
    <reference>200-ICU-900111</reference>
    <title>Band 5 Staff Nurse &lt;b&gt;Critical Care ICU&lt;/b&gt;</title>
    <description>Seeking Registered Nurse experienced in ICU mechanical ventilation, sepsis recognition, and 2 years clinical experience. Visa sponsorship considered for international NMC registrants.</description>
    <employer>St Thomas Demo Hospital NHS Foundation Trust</employer>
    <type>Permanent</type>
    <salary>£31,049 to £37,796 per annum</salary>
    <closeDate>2030-12-31</closeDate>
    <postDate>2026-12-01</postDate>
    <url>https://www.jobs.nhs.uk/candidate/jobadvert/900111</url>
    <locations><location>London, SE1</location></locations>
  </vacancyDetails>
  <vacancyDetails>
    <id>900222</id>
    <reference>200-DOC-900222</reference>
    <title>Specialty Doctor in Emergency Medicine</title>
    <description>Hospital doctor role in urgent &amp; emergency trauma care.</description>
    <employer>Manchester Royal Hospital</employer>
    <type>Fixed term</type>
    <salary></salary>
    <closeDate>2020-01-15</closeDate>
    <postDate>2019-12-01</postDate>
    <url>https://www.jobs.nhs.uk/candidate/jobadvert/900222</url>
    <locations><location>Manchester</location></locations>
  </vacancyDetails>
  <vacancyDetails>
    <id>900333</id>
    <reference>200-PHM-900333</reference>
    <title>Clinical Pharmacist — Acute Care</title>
    <description>Hospital clinical pharmacist supporting ward medication safety.</description>
    <employer>Leeds Teaching Hospitals NHS Trust</employer>
    <type>Permanent</type>
    <salary>Competitive</salary>
    <closeDate>2031-05-01</closeDate>
    <url>javascript:alert(1)</url>
    <locations><location>Leeds</location></locations>
  </vacancyDetails>
</nhsJobs>
"""


def _auth_headers(client, email: str, password: str) -> Dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_security_sanitization_url_validation_and_xxe_rejection():
    # URL validator only allows safe http(s) URLs
    assert validate_http_url("https://www.jobs.nhs.uk/candidate/jobadvert/1") == "https://www.jobs.nhs.uk/candidate/jobadvert/1"
    assert validate_http_url("javascript:alert(1)") == ""
    assert validate_http_url("data:text/html,<script>alert(1)</script>") == ""
    assert validate_http_url("file:///etc/passwd") == ""

    # Text sanitizer removes HTML tags cleanly
    clean = sanitize_plain_text("<script>alert(1)</script>Senior <b>ICU</b> Nurse &amp; Team Lead")
    assert "<script>" not in clean
    assert "Senior" in clean
    assert "ICU" in clean
    assert "&" in clean

    # XXE / DOCTYPE XML payload must raise/be caught gracefully in NHSJobsProvider
    xxe_xml = """<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><nhsJobs></nhsJobs>"""
    transport = httpx.MockTransport(lambda req: httpx.Response(200, text=xxe_xml))
    with httpx.Client(transport=transport) as http_client:
        provider = NHSJobsProvider()
        res = provider.fetch_vacancies(max_pages=1, http_client=http_client)
        assert res.vacancies == []
        assert res.error is not None


def test_nhs_xml_parsing_salary_experience_and_sponsorship_extraction():
    transport = httpx.MockTransport(lambda req: httpx.Response(200, text=SAMPLE_NHS_XML))
    with httpx.Client(transport=transport) as http_client:
        provider = NHSJobsProvider()
        res = provider.fetch_vacancies(max_pages=1, http_client=http_client)

    # Record 900333 has javascript: URL and is skipped safely; 900111 and 900222 survive
    by_ext = {v.external_id: v for v in res.vacancies}
    assert "900333" not in by_ext
    assert "900111" in by_ext and "900222" in by_ext

    icu = by_ext["900111"]
    assert icu.healthcare_role == "Registered Nurse"
    assert icu.specialty == "Critical Care & ICU Nursing"
    assert icu.min_experience_years == 2.0
    assert icu.visa_sponsorship_status == "confirmed"
    assert icu.salary_min == 31049.0
    assert icu.salary_max == 37796.0
    assert icu.salary_is_provider_estimated is False
    assert "Critical Care & ICU Monitoring" in icu.required_skills
    assert "Mechanical Ventilation Management" in icu.required_skills

    doc = by_ext["900222"]
    assert doc.healthcare_role == "Doctor"
    assert doc.salary_display == ""
    assert doc.visa_sponsorship_status == "unknown"


def test_adzuna_and_jooble_normalization_with_estimated_salary_and_missing_sponsorship():
    adzuna_payload = {
        "results": [
            {
                "id": "adz-77",
                "title": "Registered Nurse — Acute Medicine",
                "company": {"display_name": "Berlin Charite Partner Clinic"},
                "location": {"display_name": "Berlin, Germany"},
                "description": "Care for acute medical ward patients.",
                "salary_min": 42000,
                "salary_max": 48000,
                "salary_is_predicted": "1",
                "contract_time": "full_time",
                "redirect_url": "https://www.adzuna.de/details/77",
                "created": "2026-12-01T10:00:00Z",
            }
        ]
    }
    jooble_payload = {
        "jobs": [
            {
                "id": "jbl-88",
                "title": "Emergency Room Registered Nurse",
                "company": "Dubai Care Hospital",
                "location": "Dubai, UAE",
                "snippet": "ER triage nurse with 3 years experience.",
                "salary": "",
                "type": "Full-time",
                "link": "https://ae.jooble.org/desc/88",
                "updated": "2026-12-02",
            }
        ]
    }

    adz = AdzunaProvider()
    v_list = adz.parse_json_payload(
        adzuna_payload,
        country_iso="DE",
        country_name="Germany",
        jurisdiction_code="DE-FED",
        currency="EUR",
    )
    assert len(v_list) == 1
    assert v_list[0].salary_is_provider_estimated is True
    assert v_list[0].visa_sponsorship_status == "unknown"
    assert v_list[0].country_iso == "DE"

    jbl = JoobleProvider("AE")
    j_list = jbl.parse_json_payload(jooble_payload)
    assert len(j_list) == 1
    assert j_list[0].salary_display == ""
    assert j_list[0].visa_sponsorship_status == "unknown"
    assert j_list[0].country_iso == "AE"
    assert j_list[0].min_experience_years == 3.0


def test_exponential_backoff_retries_on_rate_limit_and_503():
    attempts = {"count": 0}
    sleeps: List[float] = []

    def handler(req):
        attempts["count"] += 1
        if attempts["count"] == 1:
            return httpx.Response(429, headers={"Retry-After": "1"})
        if attempts["count"] == 2:
            return httpx.Response(503)
        return httpx.Response(200, json={"ok": True})

    with httpx.Client(transport=httpx.MockTransport(handler)) as c:
        resp = request_with_backoff(c, "GET", "https://example.org/test", retries=2, sleep_fn=sleeps.append)
        assert resp.status_code == 200
        assert attempts["count"] == 3
        assert len(sleeps) == 2


def test_sync_deduplication_expiry_outage_preservation_and_quota_limit(db_session, client):
    db = db_session
    try:
        db.query(LiveVacancy).filter(LiveVacancy.provider == "test_mock_feed").delete()
        db.commit()

        v1 = NormalizedExternalVacancy(
            provider="test_mock_feed",
            external_id="dup-1",
            title="Registered Nurse — Medical ICU",
            healthcare_role="Registered Nurse",
            specialty="Critical Care & ICU Nursing",
            employer_name="Oxford Trust",
            country_iso="UK",
            country_name="United Kingdom",
            jurisdiction_code="UK-NMC",
            city_region="Oxford",
            description_excerpt="ICU nurse managing ventilators.",
            required_skills=["Critical Care & ICU Monitoring"],
            min_experience_years=1.0,
            closing_at="2030-12-31",
            source_url="https://www.jobs.nhs.uk/advert/dup-1",
            apply_url="https://www.jobs.nhs.uk/advert/dup-1",
            attribution_text="NHS Jobs Test",
            attribution_url="https://www.jobs.nhs.uk/",
        )
        v_expired = NormalizedExternalVacancy(
            provider="test_mock_feed",
            external_id="exp-1",
            title="Senior Pharmacist",
            healthcare_role="Pharmacist",
            specialty="General Nursing",
            employer_name="London Pharmacy",
            country_iso="UK",
            country_name="United Kingdom",
            jurisdiction_code="UK-NMC",
            city_region="London",
            description_excerpt="Clinical pharmacy service.",
            closing_at="2020-01-01",
            source_url="https://www.jobs.nhs.uk/advert/exp-1",
            apply_url="https://www.jobs.nhs.uk/advert/exp-1",
            attribution_text="NHS Jobs Test",
            attribution_url="https://www.jobs.nhs.uk/",
        )

        res1 = upsert_provider_vacancies(db, "test_mock_feed", [v1, v_expired])
        assert res1["inserted"] == 2
        # Expired closing date must automatically transition exp-1 -> expired
        exp_row = db.query(LiveVacancy).filter_by(provider="test_mock_feed", external_id="exp-1").first()
        assert exp_row is not None and exp_row.status == "expired"

        # Re-inserting same vacancy deduplicates cleanly without duplicates
        res2 = upsert_provider_vacancies(db, "test_mock_feed", [v1])
        assert res2["inserted"] == 0
        assert db.query(LiveVacancy).filter_by(provider="test_mock_feed", external_id="dup-1").count() == 1

        # Simulate older last_seen_at -> failure outage must NOT withdraw existing active row
        active_row = db.query(LiveVacancy).filter_by(provider="test_mock_feed", external_id="dup-1").first()
        active_row.last_seen_at = datetime.now(timezone.utc) - timedelta(hours=48)
        db.commit()

        from app.services.live_providers.base import BaseJobProvider, ProviderFetchResult

        class FailingProvider(BaseJobProvider):
            provider_key = "nhs_jobs"
            display_name = "NHS Jobs Test"
            country_coverage = "UK"
            attribution_text = "NHS Jobs"
            attribution_url = "https://www.jobs.nhs.uk/"

            def is_configured(self) -> bool:
                return True

            def fetch_vacancies(self, *, max_pages: int = 1, http_client=None) -> ProviderFetchResult:
                return ProviderFetchResult(vacancies=[], requests_made=1, error="Timeout 504 simulated")

        refresh_live_providers(db, force=True, providers_override=[FailingProvider()])
        state = db.query(LiveProviderState).filter_by(provider_key="nhs_jobs").first()
        assert state is not None and state.last_status == "error"
        db.refresh(active_row)
        assert active_row.status == "active"

        # Quota guard blocks requests cleanly when daily limit reached
        FailingProvider.daily_quota_limit = 10
        state.daily_quota_limit = 10
        state.daily_requests_used = 10
        state.quota_reset_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        db.commit()
        quota_res = refresh_live_providers(db, force=True, providers_override=[FailingProvider()])
        assert quota_res["providers"][0]["status"] == "quota_reached"
    finally:
        db.query(LiveVacancy).filter(LiveVacancy.provider == "test_mock_feed").delete()
        ensure_provider_states(db)
        st = db.query(LiveProviderState).filter_by(provider_key="nhs_jobs").first()
        if st:
            st.daily_quota_limit = None
            st.daily_requests_used = 0
            st.last_status = "ready"
            st.last_error = ""
        db.commit()


def test_live_vs_sample_separation_search_and_paste_analyzer_and_external_tracking(db_session, client):
    headers = _auth_headers(client, "ananya.sharma@demo.carebridge.ai", "DemoNurse2026!")

    # Clean live_vacancies temporarily to prove empty live feed NEVER substitutes sample jobs
    db = db_session
    db.query(LiveVacancy).delete()
    db.commit()

    empty_live = client.get("/api/v1/live-jobs", headers=headers)
    assert empty_live.status_code == 200
    empty_data = empty_live.json()
    assert empty_data["total_active_live"] == 0
    assert empty_data["results"] == []
    assert len(empty_data["official_portals"]) >= 4

    # Sample jobs endpoint still returns the synthetic demo dataset separately
    sample_res = client.get("/api/v1/jobs/matched?limit=5", headers=headers)
    assert sample_res.status_code == 200
    assert sample_res.json()["total_evaluated"] > 0

    # Seed two real-shaped LiveVacancy records (1 RN w/ missing salary & sponsorship, 1 Doctor non-RN)
    rn = LiveVacancy(
        provider="nhs_jobs",
        external_id="live-rn-1",
        title="Registered Nurse — Adult Critical Care ICU",
        healthcare_role="Registered Nurse",
        specialty="Critical Care & ICU Nursing",
        employer_name="Cambridge University Hospitals NHS",
        country_iso="UK",
        country_name="United Kingdom",
        jurisdiction_code="UK-NMC",
        city_region="Cambridge",
        description_excerpt="Provide intensive care nursing, ventilator care, sepsis management.",
        required_skills_json=json.dumps(["Critical Care & ICU Monitoring", "Mechanical Ventilation Management"]),
        min_experience_years=None,
        salary_display="",
        salary_is_provider_estimated=False,
        employment_type="Permanent",
        visa_sponsorship_status="unknown",
        closing_at="2031-06-01",
        source_url="https://www.jobs.nhs.uk/candidate/jobadvert/live-rn-1",
        apply_url="https://www.jobs.nhs.uk/candidate/jobadvert/live-rn-1",
        attribution_text="NHS Jobs Official Feed",
        attribution_url="https://www.jobs.nhs.uk/",
        status="active",
    )
    doc = LiveVacancy(
        provider="nhs_jobs",
        external_id="live-doc-1",
        title="Consultant Physician — Cardiology",
        healthcare_role="Doctor",
        specialty="Cardiac Care",
        employer_name="Royal Papworth Hospital",
        country_iso="UK",
        country_name="United Kingdom",
        jurisdiction_code="UK-NMC",
        city_region="Cambridge",
        description_excerpt="Cardiology medical consultant.",
        required_skills_json=json.dumps(["Cardiac Telemetry & ECG Interpretation"]),
        salary_display="£95,000",
        salary_is_provider_estimated=True,
        visa_sponsorship_status="not_offered",
        closing_at="2031-06-01",
        source_url="https://www.jobs.nhs.uk/candidate/jobadvert/live-doc-1",
        apply_url="https://www.jobs.nhs.uk/candidate/jobadvert/live-doc-1",
        attribution_text="NHS Jobs Official Feed",
        attribution_url="https://www.jobs.nhs.uk/",
        status="active",
    )
    db.add_all([rn, doc])
    db.commit()
    rn_id = rn.id

    # Live search & suggestions strictly reflect live_vacancies ONLY
    sugg = client.get("/api/v1/live-jobs/suggestions?q=Cambridge", headers=headers).json()
    assert any("Cambridge" in loc["label"] for loc in sugg["groups"]["locations"])

    live_list = client.get("/api/v1/live-jobs", headers=headers).json()
    assert live_list["total_active_live"] == 2
    by_ext = {r["external_id"]: r for r in live_list["results"]}
    assert by_ext["live-rn-1"]["salary_display"] == "Salary Not Provided"
    assert by_ext["live-rn-1"]["visa_sponsorship_label"] == "Visa Sponsorship Not Confirmed"
    assert by_ext["live-rn-1"]["is_live"] is True and by_ext["live-rn-1"]["is_synthetic"] is False
    # Unsupported healthcare profession gets ASSESSMENT_UNAVAILABLE honestly
    assert by_ext["live-doc-1"]["eligibility_status"] == "ASSESSMENT_UNAVAILABLE"
    assert by_ext["live-doc-1"]["salary_is_provider_estimated"] is True

    # Live Job Detail & Bookmark toggle
    detail = client.get(f"/api/v1/live-jobs/{rn_id}", headers=headers).json()
    assert detail["apply_url"] == "https://www.jobs.nhs.uk/candidate/jobadvert/live-rn-1"
    assert detail["employer_requirements"] and detail["statutory_requirements"]

    assert client.post(f"/api/v1/live-jobs/{rn_id}/save", headers=headers).json()["saved"] is True
    assert len(client.get("/api/v1/live-jobs/saved", headers=headers).json()) >= 1
    assert client.delete(f"/api/v1/live-jobs/{rn_id}/save", headers=headers).json()["saved"] is False

    # Paste-JD zero-cost analyzer evaluates external text without mutating DB
    pasted = client.post(
        "/api/v1/live-jobs/analyze-pasted",
        headers=headers,
        json={
            "title": "Critical Care ICU Nurse",
            "employer_name": "Mediclinic City Hospital Dubai",
            "country_iso": "AE",
            "description": "Need 2 years ICU nursing experience with mechanical ventilation and ACLS. Active RN license and DataFlow required.",
        },
    )
    assert pasted.status_code == 200
    pdata = pasted.json()
    assert pdata["salary_display"] == "Salary Not Provided"
    assert pdata["visa_sponsorship_label"] == "Visa Sponsorship Not Confirmed"
    assert "Critical Care & ICU Monitoring" in pdata["extracted_skills"]
    assert "does NOT confirm hiring probability" in pdata["analysis_disclaimer"]

    # External tracked application CRUD preserves self-reported marker and rejects unsafe javascript: link
    bad_ext = client.post(
        "/api/v1/applications/external",
        headers=headers,
        json={"external_title": "Bad Link", "external_url": "javascript:alert(1)"},
    )
    assert bad_ext.status_code == 400

    good_ext = client.post(
        "/api/v1/applications/external",
        headers=headers,
        json={
            "live_vacancy_id": rn_id,
            "external_title": "Registered Nurse — Adult Critical Care ICU",
            "employer_name": "Cambridge University Hospitals NHS",
            "country_iso": "UK",
            "external_url": "https://www.jobs.nhs.uk/candidate/jobadvert/live-rn-1",
            "source_provider": "NHS Jobs",
            "notes": "Submitted via NHS Trac portal.",
        },
    )
    assert good_ext.status_code == 201
    ext_obj = good_ext.json()
    assert ext_obj["is_self_reported"] is True
    assert client.patch(f"/api/v1/applications/external/{ext_obj['id']}", headers=headers, json={"status": "Interview invited"}).status_code == 200
    assert client.delete(f"/api/v1/applications/external/{ext_obj['id']}", headers=headers).status_code == 200

    # Candidate must NOT access Admin live-sources console (RBAC)
    assert client.get("/api/v1/admin/live-sources", headers=headers).status_code == 403

    # Clean up test fixtures
    db.query(LiveVacancy).filter(LiveVacancy.external_id.in_(["live-rn-1", "live-doc-1"])).delete(synchronize_session=False)
    db.commit()


def test_worldbank_parser_and_workforce_statistics_endpoint(client):
    wb_sample = [
        {"page": 1, "pages": 1, "total": 4},
        [
            {"countryiso3code": "GBR", "date": "2022", "value": 9.1},
            {"countryiso3code": "GBR", "date": "2023", "value": 9.549},
            {"countryiso3code": "GHA", "date": "2023", "value": None},
            {"countryiso3code": "GHA", "date": "2021", "value": 3.6},
        ],
    ]
    parsed = parse_worldbank_indicator_payload(wb_sample, scale_factor=10.0)
    assert parsed["GBR"] == {"value": 95.5, "year": 2023}
    assert parsed["GHA"] == {"value": 36.0, "year": 2021}

    wf = client.get("/api/v1/reference/workforce-stats").json()
    assert "never real-time hospital job vacancies" in wf["disclaimer"]
    assert len(wf["countries"]) > 10
