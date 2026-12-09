# Security & Privacy Plan — CareBridge AI

## 1. Threat Model & Key Assets
- **Protected Assets:** User credentials, candidate resumes/PII, uploaded credential documents, employer recruitment decisions, audit trails, and optional LLM API keys.
- **Primary Threats:** Unauthorized cross-role/cross-user access (IDOR), unvalidated file uploads (malware/path traversal/oversized PDFs), SQL injection, XSS, secret leakage, and unverified credential spoofing.

## 2. Security Controls Implemented

| Control Area | Implementation |
| :--- | :--- |
| **Password Hashing** | `bcrypt` (cost factor 12) via `passlib`/`bcrypt` directly; plaintext passwords never stored or logged. |
| **Authentication** | Short-lived HS256 JWT access tokens with explicit `sub`, `role`, `exp`, and `iat` claims. |
| **Authorization (RBAC + Ownership)** | FastAPI `Depends(require_role(...))` on every protected route plus resource-ownership checks (e.g., candidates only see/modify their own applications and credentials; employers only manage their organization's jobs and applicants). |
| **Input Validation** | Strict Pydantic v2 schemas, length/range bounds, enum enforcement. |
| **SQL Injection Prevention** | SQLAlchemy 2.0 parameterized ORM queries exclusively; zero string-interpolated SQL. |
| **Secure File Uploads** | Extension + MIME/magic-byte check (`%PDF-`, PNG, JPEG), max file size enforcement (`10 MB`), UUID-renamed storage paths preventing path traversal (`os.path.basename` / `Path.resolve()` checks). |
| **Integrity Hashing** | SHA-256 computed on every uploaded credential to detect tampering; explicitly documented as integrity proof only, **not** authenticity verification. |
| **CORS & Headers** | Explicit origin allowlist from `CORS_ORIGINS` (no wildcard `*` with credentials); security response headers middleware (`X-Content-Type-Options`, `X-Frame-Options`). |
| **Abuse Protection** | In-memory sliding-window rate limiting on auth and upload endpoints. |
| **Audit Logging** | Immutable `audit_logs` table recording auth events, credential reviews, regulatory updates, flagged listings, and data deletion requests. |
| **Privacy & Data Deletion** | Candidate account/profile/resume/credential deletion endpoint removing uploaded files and personal records; strict isolation of public demo accounts from private user data; zero external transmission of resumes without explicit consent. |
| **Secrets Hygiene** | `.env` ignored by Git; `.env.example` holds placeholders only. |

## 3. Explicit Security Limitations (Prototype Scope)
- Not HIPAA, GDPR, or SOC 2 certified; intended as an engineering competition prototype using synthetic demonstration data.
- Local SQLite and in-memory rate limiting are single-node; multi-worker production requires PostgreSQL, Redis rate-limiting, TLS termination, and KMS-managed object storage (e.g., S3 with server-side encryption).
