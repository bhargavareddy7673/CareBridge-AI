# CareBridge AI — Database ER Diagram

Derived from the actual SQLAlchemy models and Alembic migrations (`33` tables in Supabase PostgreSQL `public` schema).

```mermaid
erDiagram
    ROLES ||--o{ USERS : assigns
    USERS ||--o| PROFESSIONAL_PROFILES : owns
    USERS ||--o{ EMPLOYER_ORGS : manages
    USERS ||--o{ AUDIT_LOGS : triggers

    PROFESSIONAL_PROFILES ||--o{ CREDENTIALS : uploads
    CREDENTIALS ||--o{ CREDENTIAL_REVIEWS : receives
    PROFESSIONAL_PROFILES ||--o{ APPLICATIONS : submits
    PROFESSIONAL_PROFILES ||--o{ DIGITAL_TWIN_SCENARIOS : simulates

    EMPLOYER_ORGS ||--o{ JOBS : posts
    JOBS ||--o{ APPLICATIONS : receives

    COUNTRIES ||--o{ JURISDICTIONS : contains
    JURISDICTIONS ||--o{ REGULATORY_REQUIREMENTS : defines
    LIVE_VACANCY_SOURCES ||--o{ LIVE_VACANCIES : syncs
```
