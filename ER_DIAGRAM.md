# Database ER Diagram & Data Dictionary — CareBridge AI

CareBridge AI implements a 27-table normalized relational schema (Third Normal Form) managed via SQLAlchemy 2.0 and Alembic migrations (`backend/alembic/versions/3dbe41521c17_initial_schema.py`).

## Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    ROLES ||--o{ USERS : assigns
    USERS ||--o| PROFESSIONAL_PROFILES : owns
    USERS ||--o| EMPLOYERS : owns
    ORGANIZATIONS ||--o{ EMPLOYERS : employs
    ORGANIZATIONS ||--o{ JOBS : posts
    COUNTRIES ||--o{ JURISDICTIONS : contains
    JURISDICTIONS ||--o{ REGULATORY_AUTHORITIES : authorizes
    REGULATORY_AUTHORITIES ||--o{ REGULATORY_REQUIREMENTS : enforces
    REGULATORY_REQUIREMENTS ||--o{ REQUIREMENT_SOURCES : cites
    PROFESSIONAL_PROFILES ||--o{ PROFESSIONAL_SKILLS : possesses
    SKILLS ||--o{ PROFESSIONAL_SKILLS : classifies
    PROFESSIONAL_PROFILES ||--o{ QUALIFICATIONS : holds
    PROFESSIONAL_PROFILES ||--o{ CERTIFICATIONS : holds
    PROFESSIONAL_PROFILES ||--o{ EXPERIENCES : records
    JOBS ||--o{ JOB_REQUIREMENTS : specifies
    JOBS ||--o{ APPLICATIONS : receives
    PROFESSIONAL_PROFILES ||--o{ APPLICATIONS : submits
    APPLICATIONS ||--o{ APPLICATION_HISTORY : tracks
    PROFESSIONAL_PROFILES ||--o{ CREDENTIALS : uploads
    CREDENTIALS ||--o{ CREDENTIAL_REVIEWS : audited_by
    PROFESSIONAL_PROFILES ||--o| CAREER_DIGITAL_TWINS : projects
    CAREER_DIGITAL_TWINS ||--o{ CAREER_SCENARIOS : simulates
    CAREER_SCENARIOS ||--o{ PATHWAY_STEPS : sequences
    USERS ||--o{ AUDIT_LOGS : generates
```

## Core Data Dictionary Summary

- **`roles` / `users`:** Identity, bcrypt password hash (`rounds=12`), active flag, `is_demo` sandbox tag.
- **`countries` / `jurisdictions` / `regulatory_authorities`:** Country ISO metadata + WHO 2023 Safeguards list (`who_safeguard_listed`, `who_region`, workforce density, UHC index) + explicit UAE authority split (`AE-DHA`, `AE-DOH`, `AE-MOHAP`, `AE-SHA`).
- **`regulatory_requirements` / `requirement_sources`:** Directed dependency graph nodes (`prerequisite_codes_json`, `alternative_group`, `official_fee_display`, `estimated_cost_usd`, `estimated_weeks`, `status`, `source_url`, `review_date`, `uncertainty_notes`).
- **`professional_profiles` & normalized child tables (`professional_skills`, `qualifications`, `certifications`, `experiences`):** Verified/user-reviewed baseline strictly separated from `career_digital_twins` & `career_scenarios`.
- **`organizations` / `employers` / `jobs` / `job_requirements`:** Employer verification status, automated fraud risk score (`fraud_risk_score`, `fraud_risk_level`, `fraud_flags_json`), and `is_synthetic` labeling.
- **`applications` / `application_history`:** Full ATS workflow (`Submitted` -> `Under review` -> `Shortlisted` -> `Interview scheduled` -> `Interview completed` -> `Offer issued` -> `Accepted`/`Rejected`/`Withdrawn`) with immutable history timestamps.
- **`credentials` / `credential_reviews`:** Uploaded document metadata, SHA-256 integrity hash, and human review audit trail.
- **`ethical_recruitment_rules` / `fraud_risk_indicators` / `audit_logs`:** Governance, ethical policy text, fraud weights, and immutable security audit events.
