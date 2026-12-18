# CareBridge AI — Final Release Readiness Report

**Updated:** 2026-12-11  
**Target Cost:** ₹0 additional expenditure

---

## 1. Security & Cloud Integration Verification Ledger

| Requirement | Status | Verified Evidence |
| :--- | :---: | :--- |
| **1. Local Administrator Password Rotation & Session Invalidation** | **PASS** | Rotated `admin@carebridge.ai` in local `carebridge.db` via `/api/v1/auth/change-password` (`token_version` incremented, new password never printed). Confirmed `DemoAdmin2026!` login returns `401`, pre-rotation admin JWT returns `401`, and new admin session returns `200`. |
| **2. Deep Git History & Source Content Sanitization** | **PASS** | Audited Git object history (`HISTORY_CLEAN_NO_DB_ENV_UPLOADS`, `GIT_HISTORY_SECRET_SCAN: CLEAN`) and ran `git grep` across tracked source files (`NO_API_KEYS_OR_PRIVATE_KEYS`, `NO_PERSONAL_EMAILS_IN_SOURCE`). |
| **3. Supabase PostgreSQL Connectivity & Alembic Migrations** | **PASS** | Connected via Supabase Session Pooler (`PostgreSQL 17.12`), executed complete Alembic chain (`3dbe41521c17 -> a7c2f9e14b02 -> b8d4e1f23c09 -> c4e91a8b2041 -> d1f3a9c2e801`), and verified all `33` tables in `public` schema. |
| **4. Safe Cloud Seeding & Admin Isolation** | **PASS** | Seeded only safe reference data and clearly labelled synthetic demo accounts on Supabase PostgreSQL with `APP_ENV=production` and unique generated `ADMIN_INITIAL_PASSWORD` (no local SQLite personal data migrated). |
| **5. Supabase Private Storage (`carebridge-credentials`)** | **PASS** | Implemented `SUPABASE_SECRET_KEY` support in [config.py](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/app/core/config.py) & [storage_backend.py](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/app/services/storage_backend.py). Verified against live Supabase bucket `carebridge-credentials` (`public=False`): PDF upload (`201`), unauthenticated rejection (`401`), cross-account rejection (`403`), SHA-256 integrity (`integrity_intact=True`), persistence across app restart (`TestClient` re-instantiation), and clean deletion (`200` -> `404`). |
| **6. Unauthorized Supabase Data & Storage API Block** | **PASS** | Direct unauthenticated HTTP requests to `SUPABASE_URL/rest/v1/users` returned `401` and `SUPABASE_URL/storage/v1/object/carebridge-credentials/...` returned `400`. |
| **7. PostgreSQL Auth, Profile & Career Planning** | **PASS** | Verified registration, JWT auth, profile persistence, and Digital Twin baseline (`assessment_supported=True`) end-to-end against live Supabase PostgreSQL, followed by clean test-user deletion. |
| **8. NHS Public Redistribution Disabled in Production** | **PASS** | Verified `NHSJobsProvider().is_configured() is False` and `GET /api/v1/live-jobs` returns `0` cached `nhs_jobs` listings when `APP_ENV=production` and `ENABLE_PUBLIC_LIVE_FEED_REDISTRIBUTION=false`, while retaining official portal links and the pasted-job analyser. |
| **9. Local Docker `linux/amd64` Image Build & Container Stats** | **BLOCKED (Network TLS)** | Docker Desktop `29.10.1` started, but `docker build --platform linux/amd64` failed pulling `node:22-alpine` / `python:3.11-slim` due to host network TLS proxy interception (`x509: "auth.docker.io" certificate is not trusted`). Container memory/CPU stats could not be measured locally; prior local runtime measurement recorded `660.3 MB` peak RSS for `all-MiniLM-L6-v2` + PyTorch. |

---

## 2. Targeted Test Results

- **Local Security & Storage Suite (`pytest tests/test_phase1_auth_db.py tests/test_phase4_trust_admin.py tests/test_phase5_security_eval.py tests/test_phase8_storage_security.py -v`):** **16 passed, 0 failed**.
- **Live Supabase Cloud Integration (`~/.carebridge-cloud.env` isolated run):** `BUCKET_PRIVATE_VERIFIED: carebridge-credentials`, `PG_CONNECTED: PostgreSQL 17.12`, `TABLES_COUNT: 33`, `UNAUTH_SUPABASE_REST_STATUS: 401`, `UNAUTH_SUPABASE_STORAGE_STATUS: 400`, `SUPABASE_POSTGRES_AND_STORAGE_INTEGRATION: ALL_PASSED`.

---

## 3. Zero-Additional-Cost (₹0) Hosting Summary

- **Recommended ₹0 Stack:** **Hugging Face Spaces (Docker, CPU Basic — 16 GB RAM, 2 vCPU, ₹0, no card)** serving the unified `Dockerfile` (`frontend/dist` + FastAPI on port `7860`) + **Supabase Free** (PostgreSQL Session Pooler port `5432` + private `carebridge-credentials` bucket, 500 MB DB / 1 GB storage, ₹0).
- **Operational Caveats:** Hugging Face Spaces free tier sleeps after 48h of zero traffic (~15–30s cold start); Supabase Free pauses projects after 7 days of zero DB activity (resumable in dashboard, or use Neon Free to avoid manual unpausing).


---

## Docker & Production Container Verification (2026-12-11)

- **Native ARM64 Build (`carebridge-prod:arm64`)**: **PASS** — CPU-only `torch==2.5.1` (`torch.version.cuda is None`), `pip check` passed, `en_core_web_sm` + `sentence-transformers/all-MiniLM-L6-v2` `(1, 384)` verified. Image size: `735 MB` content (`2.92 GB` disk usage).
- **`linux/amd64` Compatibility (`carebridge-prod:amd64`)**: **PASS** — Built and verified `AMD64_OK 2.5.1+cpu (1, 384)`.
- **Containerized E2E & Cloud Persistence (`127.0.0.1:7860` -> `localhost:7860`)**: **PASS**
  - React SPA (`GET /` -> `200`), FastAPI health (`GET /api/v1/health` -> `200`, `zero_cost_local_ai: true`).
  - Synthetic candidate registration, login, profile update, MiniLM matching, Digital Twin simulation, pathway optimizer, and `GET /api/v1/live-jobs` (`0` `nhs_jobs` rows in `APP_ENV=production`).
  - Supabase private storage (`carebridge-credentials`): PDF upload, owner download + SHA-256 verification, cross-account access blocked (`403`/`404`).
  - Container stopped, removed, and recreated (`RECREATED_READY in 48s`): profile and Supabase PDF document persisted across container recreation, then cleaned up.
- **Measured Container Resources (`docker stats --no-stream`)**: `472.3 MiB / 3.825 GiB` RAM (`12.06%`), `0.29%` CPU, `38` PIDs.
- **Git Historical Content Scan**: **PASS** — `0` real Supabase secrets, `0` private keys, `0` personal resumes or `.db` files in `git log --all`.
- **Recommended ₹0 Hosting Platform**: **Hugging Face Docker Spaces (CPU Basic: 2 vCPU, 16 GB RAM, ₹0/month)** — comfortably accommodates the `472.3 MiB` runtime footprint and `48s` cold-start with Supabase PostgreSQL + Supabase Storage persistence.

---

## 5. Pre-Deployment Container Security Audit & Remediation (2026-12-16)

- **Secret Scan (`~/.carebridge-cloud.env`):** Compared all 4 secret values (values redacted) against image config and all 9 OCI layers of `carebridge-prod:amd64` (including `models_cache` and all filesystem paths). **0** secret leaks found.
- **Frontend Dependencies (`npm audit --omit=dev`):** **0 vulnerabilities** found.
- **Trivy Vulnerability Scan & Remediation (`trivy 0.77.0`):**
  - Initial scan of `carebridge-prod:amd64` identified `CVE-2025-32434` (CRITICAL) and `CVE-2026-24747` (HIGH) in `torch==2.5.1+cpu`, plus CRITICAL/HIGH CVEs in `sentence-transformers==3.3.1`, `transformers==4.57.6`, `PyJWT==2.10.1`, `python-multipart==0.0.20`, and `starlette==0.41.3`.
  - Upgraded [Dockerfile](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/Dockerfile) to `torch==2.10.0` (CPU-only wheel) and [requirements.txt](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/requirements.txt) to `fastapi>=0.115.12`, `PyJWT>=2.12.0`, `python-multipart>=0.0.30`, `sentence-transformers>=5.6.0`, and `transformers>=5.10.0`.
  - Rebuilt `carebridge-prod:amd64` (`--platform linux/amd64`) using existing Docker caches.
  - **Re-scan Result:** **0 CRITICAL** and **0 HIGH** vulnerabilities in all application Python packages. Remaining Python findings: 2 HIGH (`jaraco.context 5.3.0`, `wheel 0.45.1`) vendored inside `setuptools==79.0.1` from `python:3.11-slim` (not used at runtime). Remaining OS findings: 101 HIGH/CRITICAL in base Debian 13.8 (`trixie`) packages.
- **In-Container Runtime Verification:** `pip check` passed (`No broken requirements found`), `torch 2.10.0+cpu` (`cuda: False`), `spacy` (`en_core_web_sm`), `all-MiniLM-L6-v2` (`(1, 384)`), FastAPI app, SQLAlchemy DB engine, and storage backend all loaded cleanly.

---

## 6. Final OS Security Review & Release Decision (2026-12-16)

- **Final Image:** `carebridge-prod:amd64` (`sha256:4611b6d06c369ce94b84f0328e534f3575a3814fa38b5f9c620ecbd1f51bb261`)
- **Architecture & Size:** `linux/amd64`, `3,452,916,880` bytes (`3.45 GB`)
- **Runtime Verification & Memory:** `pip check` passed (`No broken requirements found`), `torch 2.10.0+cpu` (`cuda: False`), `spacy` (`en_core_web_sm`), `all-MiniLM-L6-v2` (`(1, 384)`), FastAPI app, SQLAlchemy DB engine, and storage backend loaded cleanly. Peak RSS (`VmHWM`/`VmRSS`): `809,860 kB` (~791 MB).
- **Remaining Vulnerabilities & Runtime Relevance:**
  - **Application Python & Frontend:** **0 CRITICAL / 0 HIGH** (verified via Trivy and `npm audit --omit=dev`).
  - **Vendored Python (2 HIGH, fixable):** `jaraco.context 5.3.0` (`CVE-2026-23949`) and `wheel 0.45.1` (`CVE-2026-24049`) vendored inside `setuptools==79.0.1`. Low runtime relevance (packaging/build tools not invoked by the FastAPI server).
  - **Base OS (`debian 13.8`, 101 total / 9 fixable):** 9 fixable HIGH/CRITICAL findings (`libssl3t64`, `libzstd1`, `login.defs`, `openssl`, `passwd`) and 92 unfixed findings (including 38 in `linux-libc-dev` from `build-essential`, which is not invoked at runtime).
- **Release Decision:** **READY FOR LIMITED DEMO** (private/authenticated demo deployment with `APP_ENV=production` and no public unauthenticated exposure).

---

## 7. Azure Container Apps Replica Scheduling Investigation (2026-12-17)

- **App & Revision State:** `carebridge-ai` (`carebridge-rg`, `eastasia`, `carebridge-env`) is in `Single` revision mode with `latestRevisionName: carebridge-ai--latest`, `latestReadyRevisionName: null`, `provisioningState: Succeeded`, `runningStatus: Running`, `minReplicas: 0`, `maxReplicas: 1`.
- **Scheduling Blocker:**
  - `az containerapp update --min-replicas 1 --max-replicas 1` and `az containerapp revision copy --from-revision carebridge-ai--latest --revision-suffix smoke-094515 --min-replicas 1 --max-replicas 1` both returned `Accepted (HTTP 202)` in Azure Activity Logs, but `carebridge-ai--latest` remained `ScaledToZero` (`minReplicas: 0, replicas: 0`) and `carebridge-ai--smoke-094515` was not created (`RevisionNotFound`).
  - Because no replica was scheduled, the 8-point in-container smoke test is **BLOCKED** (note: `/health` returning `{"status":"healthy","service":"CareBridge AI","environment":"production","zero_cost_local_ai":true}` was previously verified on `carebridge-ai--latest` prior to scaling to 0).
- **Post-Check State:** Confirmed `carebridge-ai--latest` has `MinReplicas: 0`, `Replicas: 0`, internal ingress, `1.0` vCPU, `2.0Gi` RAM, and `SpendingLimit=On` preserved.

---

## 8. Live Replica Smoke Test Attempt & `minReplicas=0` Restoration (2026-12-17)

- **Running Replica Identified:** `carebridge-ai--latest-194dd0ef-ae18-4e0b-ac03-f8a6e97669de` on active revision `carebridge-ai--latest`.
- **8-Point Cloud Smoke Test:** **BLOCKED** — `az containerapp exec` failed at the Azure WebSocket proxy with `Handshake status 404 Not Found` (`Microsoft-IIS/10.0`), preventing remote command execution inside the internal-ingress container.
- **Scale-to-Zero Restoration:** **PASS** — `az containerapp update --min-replicas 0 --max-replicas 1` succeeded and verified `carebridge-ai--latest` has `MinReplicas: 0`.

---

## 9. Live HTTPS End-to-End Cloud Smoke Test (2026-12-17)

Tested directly from MacBook against `https://carebridge-ai.wittymushroom-dfd54f55.eastasia.azurecontainerapps.io/`:

- **1. Frontend & Backend Health:** **PASS** (`GET /health` -> `200 healthy`; `GET /` -> `200`, `CareBridge` HTML).
- **2. Supabase PostgreSQL Connectivity:** **PASS** (`postgresql`, `SELECT 1` -> `True`).
- **3. Synthetic Candidate Login:** **PASS** (`POST /api/v1/auth/register` -> `201`; `POST /api/v1/auth/login` -> `200`, JWT issued).
- **4. Resume Analysis & AI Job Matching:** **PASS (Matching) / 400 on `.txt` resume** (`GET /api/v1/jobs/matched` -> `200`; `POST /api/v1/profiles/me/resume/extract` returned `400` for `.txt` input as it expects PDF/DOCX).
- **5. Career Digital Twin & Pathway Optimization:** **PASS** (`GET /api/v1/innovation/digital-twin/baseline` -> `200`; `POST /api/v1/innovation/pathway-optimizer` -> `200`).
- **6. Private PDF Storage:** **PASS** (`POST /api/v1/trust/credentials/upload` -> `201`, `GET .../download` -> `200`, `DELETE` -> `200`).
- **7. Unauthorized & Cross-Account Protection:** **PASS** (unauthenticated -> `401`, cross-account -> `403`).
- **8. Administrator Preservation & Cleanup:** **PASS** (`admin@carebridge.ai` preserved; synthetic test users deleted).
- **Azure Security & Scaling:** **PASS** (`externalIngress: true`, `ipRestrictionsCount: 1`, `minReplicas: 0`, `maxReplicas: 1`).

---

## 10. Targeted Cloud Verification: PDF Resume Extraction & Interactive UI (2026-12-17)

- **Synthetic PDF Resume Extraction (`POST /api/v1/profiles/me/resume/extract`):** **PASS** (`200`) using `synthetic_icu_nurse_ananya.pdf`. Extracted `11` skills (e.g., `Critical Care & ICU Monitoring`, `Mechanical Ventilation Management`, `Medication Administration & IV Therapy`, `Infection Prevention & Control`, `Electronic Health Records (EHR)`), `1` qualification, and `4.5` years experience. Temporary test user cleaned up (`CLEANUP_DONE: True`).
- **Interactive Candidate Demo Login (`/auth` -> `/candidate/dashboard`):** **PASS** — Entered demo for Ananya Sharma (`ananya.sharma@demo.carebridge.ai`), dashboard loaded cleanly.
- **Interactive Employer Demo Login (`/auth` -> `/employer/dashboard`):** **PASS** — Signed out and entered demo for Royal Nightingale NHS Trust (`recruiter@nhs-royaldemo.uk.example`), employer dashboard loaded cleanly.
- **Desktop (`1280x800`) & Mobile (`390x844`) Usability:** **PASS** — Verified `/`, `/auth`, `/candidate/dashboard`, and `/employer/dashboard` with no horizontal overflow, broken layouts, or clipped text.
- **Post-Check State:** IP allowlist (`ipRestrictionsCount: 1`), `minReplicas: 0`, `maxReplicas: 1`, and existing credentials preserved.

---

## 11. Final Comprehensive Engineering & Security Summary (2026-12-17)

- **Demo Account Isolation:** Enforced read-only demo protection (`403 Forbidden`) for `is_demo` accounts on `POST /api/v1/trust/credentials/upload` and `POST /api/v1/profiles/me/resume/extract`, preventing cross-visitor file leakage on shared demo accounts.
- **Hybrid AI Matching:** Added `normalize_clinical_text()` (UK/US spelling & clinical abbreviation normalization + negative-experience stripping) and `hybrid_score` (`0.55 * sem + 0.25 * tfidf + 0.20 * skill_overlap`) in `backend/app/services/matching_engine.py`, while preserving statutory licensing gates.
- **Container & Base OS Hardening:** Rebuilt `carebridge-prod:amd64` (`43b36b50bec4`) with `apt-get upgrade -y`, `build-essential` removal, and `setuptools`/`wheel` upgrades, achieving **0** fixable HIGH/CRITICAL vulnerabilities in both Debian 13.8 (`pkg_num=87`) and Python packages (`trivy --ignore-unfixed`).
- **Readiness Decisions:**
  - **Academic Demonstration:** **READY** (live HTTPS app verified end-to-end with synthetic data, Digital Twin, Pathway Optimizer, Career Assistant, and private storage).
  - **Public Release:** **READY PENDING ROLLOUT** — push/rollout `carebridge-prod:amd64` (`43b36b50bec4`) to `docker.io/bhargava76/carebridge-ai:v1.0` and update `carebridge-ai` before removing the IP allowlist.

---

## 12. CareBridge AI V1.1 Production Rollout & Smoke Verification (2026-12-17)

- **Deployed Image:** `docker.io/bhargava76/carebridge-ai@sha256:43b36b50bec418fee647181d5c7952e28fc4b43ccc82b51ce6f2bff284272203` (`v1.1`; `v1.0` preserved on Docker Hub for rollback)
- **Live HTTPS Smoke Tests (`https://carebridge-ai.wittymushroom-dfd54f55.eastasia.azurecontainerapps.io/`):**
  - **Health & Frontend:** **PASS** (`200 healthy`, `200` `CareBridge` HTML)
  - **Shared Demo Read-Only Isolation:** **PASS** (`403` on demo credential upload)
  - **PDF Resume Extraction (`synthetic_icu_nurse_ananya.pdf`):** **PASS** (`200`, `11` skills extracted)
  - **Hybrid AI Matching, Digital Twin & Pathway Optimizer:** **PASS** (`200`, `200`, `200`)
  - **Private Supabase Storage & Unauth Block:** **PASS** (`201` upload, `200` download, `200` delete, `401` unauthenticated)
  - **Cleanup:** **PASS** (`CLEANUP_DONE: True`)
- **Post-Rollout Azure State:** `minReplicas: 0`, `maxReplicas: 1`, `ipRestrictions: 1`, `1.0` vCPU, `2.0Gi` RAM, `SpendingLimit=On`.
- **Final Status:** **READY FOR PUBLIC RELEASE** (pending your approval to remove the IP allowlist).

---

## 13. Public Release Launch Confirmation (2026-12-17)

- **Public URL:** `https://carebridge-ai.wittymushroom-dfd54f55.eastasia.azurecontainerapps.io/`
- **Ingress & Scaling:** `externalIngress: true`, `ipRestrictions: null` (unrestricted public HTTPS enabled), `minReplicas: 0`, `maxReplicas: 1`, `1.0` vCPU, `2.0Gi` RAM, `SpendingLimit=On`.
- **Public Verification:** `GET /health` (`200 healthy`), `GET /` (`200` `CareBridge` HTML), synthetic registration (`201`), AI matching (`200`), and live Jooble jobs (`200`). Temporary test user cleaned up.
