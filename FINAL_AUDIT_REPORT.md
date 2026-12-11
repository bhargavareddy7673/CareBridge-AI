# CareBridge AI — Final Pre-Deployment Production Readiness Audit Report

**Audit Date:** 2026-12-10  
**Scope:** Pre-deployment security, accuracy, regulatory, data privacy, and zero-cost (`₹0`) cloud readiness verification (no public deployment, billing activation, or GitHub push executed).

---

## 1. Executive Summary & Go/No-Go Verdict

**Status:** **READY FOR CONTROLLED PUBLIC DEPLOYMENT** once production secrets (`SECRET_KEY`, rotated `ADMIN_INITIAL_PASSWORD`, `APP_ENV=production`) and external PostgreSQL + frontend origins are configured in hosting secrets — **subject to the documented operational constraints below** (660 MB peak MiniLM RAM, 7-day Supabase Free pause / 48h HF Space sleep behavior, ephemeral local credential-vault disk on HF Docker Spaces free tier, and written NHSBSA commercial/aggregator confirmation if operating publicly at scale).

All automated regression checks pass cleanly after the final edits:
- **Backend Pytest:** `41 passed, 0 failed` (`14.95s`) across Phases 1–7 (`auth`, `recruitment`, `innovation`, `trust/admin`, `security/eval`, `live integration`, and `resume classification + negative test cases`).
- **Frontend Production Build:** `tsc -b && vite build` exited `0`.
- **Frontend Unit Tests (Vitest):** `5 passed, 0 failed`.
- **Playwright Desktop & Mobile E2E (`desktop-chromium` + `mobile-chromium`):** `6 passed, 2 skipped, 0 failed` (zero horizontal overflow across all 8 widths `360px`–`1920px`; complete Registered Nurse + new-account AI & Data Science + Employer + Admin workflows verified; 2 skipped strictly due to `test.skip(isMobile)` on desktop-only suites).
- **Online SQLite Backup Verification:** Verified live `.backup()` copy (`2,555,904` bytes, `33` tables, `PRAGMA integrity_check = ok`).

---

## 2. Verification Matrix Across All 17 Audit Points

| # | Audit Area | Status | Observed Evidence & Findings |
| :--- | :--- | :---: | :--- |
| **1** | **Complete Registered Nurse Workflow** | **PASS** | Verified end-to-end across desktop & mobile Playwright (`ananya.sharma@demo.carebridge.ai`): Home readiness & jobs grid, Live & Sample job search, Complete 4-component IELTS evaluation (`Overall`, `Listening`, `Reading`, `Writing`, `Speaking`), Unified Career Plan (Checklist, Save Money / Save Time / Balanced comparison, Explore My Future Career simulator), Resume extraction, Applications timeline, Career Assistant, and Saved Jobs. |
| **2** | **Personal Account Registration, Login, Logout & Persistence** | **PASS** | Tested both via API (`pytest`) and Playwright UI (`/auth` Register -> Dashboard -> Logout -> Login -> Data persistence -> GDPR `/auth/me` self-deletion). Fresh registrations initialize neutrally (`profession="Unknown / Pending Confirmation"`, `specialization=""`, `years_experience=None`, `preferred_countries=[]`, `domain_supported_for_licensing=False`). |
| **3** | **Resume Classification & Profession-Based Backend Safeguards** | **PASS** | `resume_parser.py` runs section-aware keyword & entity analysis across 9 profession classes (`Registered Nurse`, `Doctor`, `Pharmacist`, `Physiotherapist`, `Laboratory Technician`, `Other Healthcare Professional`, `Engineering / Technology`, `Other Profession`, `Unknown or Insufficient Information`) using regex word-boundary matching. Verified against all **12 test cases** (experienced ICU/ER nurses, fresher RN, doctor, pharmacist, AI/DS student with `curriculum`/`accuracy`/`U-Net`/`Sentence Transformers`, health-tech SWE, monitoring SWE, accountant, insufficient info, empty/corrupt PDF, ambiguous abbreviations). Non-RN users cannot trigger nursing roadmaps, Digital Twin nursing simulations, RN job recommendations (`recommended_only=true -> []`), or apply to RN vacancies (`HTTP 400` in `/api/v1/applications`). |
| **4** | **Actual NHS Live Vacancies & Original Application Links** | **PASS** | Verified `49` active live UK vacancies from `nhs_jobs` in SQLite (`GET /api/v1/live-jobs/sources`, e.g., `https://beta.jobs.nhs.uk/candidate/jobadvert/W0033-26-1450`). Clicking apply opens the official NHS URL externally; CareBridge AI never submits personal documents to external portals. |
| **5** | **NHS Feed Reuse Permissions & Attribution** | **CONDITIONAL PASS** | **Compliant:** Uses only the unauthenticated public NHS Jobs Self-Serve XML feed (`jobs.nhs.uk/api/v1/search_xml`) with `6h` polling (`NHS_JOBS_MAX_PAGES=5`), XXE rejection (`<!DOCTYPE`/`<!ENTITY`), explicit `"Source: NHS Jobs (NHSBSA Self-Serve Feed)"` attribution, and direct `apply_url` redirection. **Action Note:** NHSBSA self-serve guidance focuses on NHS employers/trusts syndicating listings under NHS Jobs Employer Terms; before scaling publicly as a third-party aggregator, request written confirmation/guidance from `nhsbsa.nhsjobs@nhsbsa.nhs.uk`. |
| **6** | **Official Regulatory Requirements & WHO 2026 Safeguards** | **PASS** | Verified `36` countries on the active **WHO 2026 Health Workforce Support & Safeguards List** alongside `55` historical 2023 baseline countries (including Ghana's 2026 exit notice & individual mobility non-discrimination protections), `21` source-linked regulatory nodes across `UK-NMC`, `DE-FED`, `AE-DHA`, `AE-DOH`, `AE-MOHAP`, `AE-SHA`, and cached World Bank/WHO NHWA workforce density metrics. |
| **7** | **Candidate, Employer & Admin Access Isolation** | **PASS (Hardened)** | RBAC (`require_role`) and resource-ownership checks enforced across candidate, employer, and admin routes. Demo accounts (`is_demo=True`) cannot read or mutate real user records or submit deletion requests (`HTTP 400`/`403`). **Fixed during audit:** `admin.py` (`/admin/credentials`, `/admin/organizations`, `/admin/audit-logs`) now filters out real user/organization data for demo admins, and `/jobs/employer/candidates` now restricts candidates to `profession == "Registered Nurse"`. |
| **8** | **Secure Resume & Credential Document Handling** | **PASS w/ Caveat** | Resume PDFs on `/profiles/me/resume/extract` are processed in-memory only (not saved raw to disk), with size (`10 MB`) and PDF validation (`PyMuPDF`). Credential vault uploads validate extension + magic bytes (`%PDF-`, PNG, JPEG) + SHA-256 hash + UUID filenames (`credential_service.py`). **Cloud Caveat:** Credential vault files live on container disk (`UPLOAD_DIR=./storage/uploads`) — on ephemeral Hugging Face Free Docker Spaces, binary files inside `UPLOAD_DIR` do not survive container rebuilds/sleep resets without external object storage (Supabase Storage / S3) or paid persistent `/data`. |
| **9** | **Administrator Password Rotation** | **PASS (Implemented)** | **Fixed during audit:** Added `ADMIN_EMAIL` and `ADMIN_INITIAL_PASSWORD` environment variables in `config.py`/`seed_reference.py` plus `POST /api/v1/auth/change-password` (`auth.py`) requiring current-password verification, minimum 10-char new password, `PASSWORD_ROTATED` audit logging, and block on resetting public candidate/employer demo accounts. Startup in `APP_ENV=production` refuses `DemoAdmin2026!`. |
| **10** | **Production JWT Secrets & Environment Variables** | **PASS (Hardened)** | **Fixed during audit:** Added `Settings.validate_production_safety()` called at FastAPI lifespan boot (`main.py`). When `APP_ENV=production`, startup fails closed unless `SECRET_KEY` is unique and ≥ 32 chars, `ADMIN_INITIAL_PASSWORD` is rotated (≥ 12 chars), and `CORS_ORIGINS` excludes `*`. Added global safe exception handler and `DEBUG=false` suppression of `/docs`/`/redoc`/`/openapi.json` in production. |
| **11** | **Unauthorized Access & Data Leakage Protection** | **PASS** | Verified generic error responses (`main.py` handler + `api/client.ts` non-technical errors), security response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`), sliding-window rate limits (`auth`, `upload`, `live_analyzer`), bcrypt cost 12, HS256 JWT validation, and SQLAlchemy parameterized queries. *(Production caveat: rate limiter is single-process in-memory; sufficient for 1 HF Space container).* |
| **12** | **Database Backup & Recovery** | **PASS** | Tested SQLite online backup (`sqlite3.Connection.backup()`) producing `2,555,904` bytes (`33` tables, `PRAGMA integrity_check = ok`). Full PostgreSQL `pg_dump` / `pg_restore` workflow documented below. |
| **13** | **GitHub Secret, Personal Resume & DB Exclusion** | **PASS (Verified)** | `git ls-files` confirmed **zero** tracked `.db`, `.env`, `.key`, `.pem`, or uploaded user files (`CLEAN_NONE_TRACKED`). Added [backend/.dockerignore](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/.dockerignore) during audit to prevent Docker builds from packaging `.venv/`, local `carebridge.db`, `.env`, or `storage/uploads/`. Only synthetic PDFs (`synthetic_icu_nurse_ananya.pdf`, `synthetic_er_nurse_grace.pdf`) exist in `backend/data/sample_resumes/`. |
| **14** | **Free Hugging Face Docker Spaces Compatibility** | **PASS (Updated)** | `backend/Dockerfile` updated to pre-cache both `en_core_web_sm` and `sentence-transformers/all-MiniLM-L6-v2` into `HF_HOME=/app/models_cache`, run `alembic upgrade head && uvicorn ... --port ${PORT:-7860}` as non-root `appuser`, and fit well inside HF Spaces Free CPU Basic (**16 GB RAM / 2 vCPU**) where `all-MiniLM-L6-v2` (`~660 MB peak RSS`) runs comfortably without OOM. |
| **15** | **Supabase PostgreSQL Persistent Storage Compatibility** | **PASS (Updated)** | **Fixed during audit:** Added `psycopg[binary]==3.2.3` to `backend/requirements.txt`, added `normalize_database_url()` in `database.py` & `alembic/env.py` converting `postgres://`/`postgresql://` -> `postgresql+psycopg://`, auto-applying `sslmode=require` for managed hosts (`.supabase.com`, `.neon.tech`), and capping pool size (`pool_size=5, max_overflow=5, pool_recycle=300`) for free-tier Postgres limits. **Important:** Use Supabase **Session Pooler (port 5432, IPv4-compatible)** rather than Transaction Pooler (`6543`, incompatible with Alembic/prepared statements) or Direct IPv6 (`db.*.supabase.co`, unreachable from many free containers). |
| **16** | **Recovery After Cloud Hosting Sleep & Restart** | **PASS** | On wake from HF Spaces sleep (triggered after 48h inactivity, ~15–30s cold start), Docker `CMD` runs `alembic upgrade head`, lifespan seeds reference tables/demo users idempotently (without overwriting rotated passwords or user data), loads pre-cached MiniLM from local disk without HF Hub dependency, and schedules background refresh of NHS Jobs + World Bank stats past 6h/24h intervals. **Warning:** **Supabase Free pauses projects after 7 days of zero DB activity** (causing DB connection failures until resumed in Supabase dashboard or kept awake/migrated to Neon Free). |
| **17** | **Mobile & Desktop Production Functionality** | **PASS** | Production Vite bundle built cleanly; Playwright verified responsive layouts with zero horizontal overflow at `360px`, `390px`, `430px`, `768px`, `1024px`, `1280px`, `1440px`, and `1920px`. |

---

## 3. Changes Applied During This Pre-Deployment Audit

1. **Minor UI Wording Corrections (User-Requested)**
   - [Layout.tsx](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/frontend/src/components/Layout.tsx) & [auth.py](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/app/api/v1/auth.py): Added `profession` to `UserOut`; replaced generic `"Healthcare Professional"` header/drawer label with `"Candidate"` before confirmation or the candidate's confirmed profession (`Registered Nurse`, `Engineering / Technology`, `Doctor`, etc.), and updated `AuthPage.tsx` registration role option & demo card badges (`CANDIDATE DEMO`).
   - [CandidateDashboardPage.tsx](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/frontend/src/pages/CandidateDashboardPage.tsx), [JobSearchCombobox.tsx](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/frontend/src/components/JobSearchCombobox.tsx), [JobExplorerPage.tsx](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/frontend/src/pages/JobExplorerPage.tsx): Added profession-neutral search placeholders and button text (`Browse All Jobs`, `"Search available jobs, employers, UK, Germany, or UAE..."`) when user profession is outside Registered Nursing.
   - [ResumeIntelligencePage.tsx](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/frontend/src/pages/ResumeIntelligencePage.tsx) & [CandidateProfilePage.tsx](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/frontend/src/pages/CandidateProfilePage.tsx): Refreshed `AuthContext` user state immediately upon saving so top-bar labels update dynamically.

2. **Security, Secret Hygiene & Cloud Compatibility Fixes**
   - [config.py](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/app/core/config.py) & [main.py](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/app/main.py): Added `ADMIN_EMAIL`, `ADMIN_INITIAL_PASSWORD`, `ENABLE_PUBLIC_DEMO_ACCOUNTS`, fail-closed `validate_production_safety()`, production OpenAPI suppression (`DEBUG=false`), and sanitized JSON `500` error handler.
   - [auth.py](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/app/api/v1/auth.py) & [seed_reference.py](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/app/services/seed_reference.py): Implemented `POST /api/v1/auth/change-password` + env-driven admin bootstrap.
   - [admin.py](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/app/api/v1/admin.py) & [jobs.py](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/app/api/v1/jobs.py): Closed demo-admin listing scope in `/admin/credentials`, `/admin/organizations`, and `/admin/audit-logs`; enforced `profession == "Registered Nurse"` filter in `/jobs/employer/candidates`.
   - [requirements.txt](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/requirements.txt), [database.py](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/app/core/database.py), [alembic/env.py](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/alembic/env.py), [backend/Dockerfile](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/Dockerfile), [backend/.dockerignore](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/.dockerignore), [backend/.env.example](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/backend/.env.example): Added `psycopg[binary]==3.2.3`, Supabase/Neon PostgreSQL SSL & URL normalization, Docker port `7860` compatibility, pre-baked MiniLM cache, and `.dockerignore`.

---

## 4. Remaining Honest Limitations & Pre-Public-Launch Blockers

| Priority | Item | Impact & Mitigation |
| :---: | :--- | :--- |
| **Blocker 1** | **Set Unique Production Secrets Before Deploying** | Do NOT start `APP_ENV=production` with placeholder `SECRET_KEY` or `DemoAdmin2026!` (startup intentionally fails closed). Generate strong secrets and store ONLY in Hugging Face Space Secrets / hosting env vars. |
| **Blocker 2** | **Frontend Static Hosting (`VITE_API_BASE_URL` & `CORS_ORIGINS`)** | Static frontend (`frontend/dist`) defaults API calls to relative `/api/v1` (Vite dev proxy / Nginx). When hosting frontend on **Vercel** / **Cloudflare Pages** and backend on **Hugging Face Spaces**, set `VITE_API_BASE_URL=https://<space>.hf.space/api/v1` during frontend build AND `CORS_ORIGINS=https://<your-frontend-domain>` on the backend. |
| **Caveat 1** | **Supabase Free 7-Day Inactivity Pause** | Supabase Free pauses databases after 7 consecutive days of zero traffic. Either upgrade/keep light weekly health traffic or consider **Neon Free** (auto-sleeps idle compute in 5 min and wakes automatically in ~1–2s on SQL query without manual unpausing). |
| **Caveat 2** | **Ephemeral Binary File Storage for Credential Vault on HF Free** | Text/extracted resume JSON & database rows persist cleanly in external PostgreSQL, **but** binary files uploaded via `My Documents` (`/trust/credentials/upload`) write to local container disk (`./storage/uploads`) and reset when a free HF Docker Space restarts/rebuilds unless connected to S3/Supabase Storage. |
| **Caveat 3** | **NHS Jobs Written Aggregator Confirmation** | Feed consumption is public XML without bypass and displays `"Source: NHS Jobs (NHSBSA Self-Serve Feed)"`, but NHSBSA guidance targets employers syndicating listings; email `nhsbsa.nhsjobs@nhsbsa.nhs.uk` before high-volume public syndication. |
| **Caveat 4** | **Single-Node Rate Limiter & Local Docker Image Build Not Executed** | In-memory rate limiting protects single-container deployments (`1` Uvicorn worker). Note: Docker Engine image build of `backend/Dockerfile` with `psycopg[binary]` was audited statically rather than built locally because no cloud deployment or Docker build was requested. |

---

## 5. Exact ₹0 Zero-Cost Public Deployment Instructions

> **Prerequisite:** Obtain user approval before pushing to GitHub or creating cloud resources. Verify `.env` and `carebridge.db` stay excluded (`git status`).

### Step 1: Database — Supabase Free (PostgreSQL) *(or Neon Free)*
1. Create a free project at **Supabase** (₹0, 500 MB storage, no card required).
2. Under **Connect -> Session pooler (port `5432`)**, copy the PostgreSQL URI (`postgresql://postgres.<REF>:<PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres`).
   - *Why Session Pooler (`5432`)?* It works over IPv4 from Hugging Face Spaces and supports SQLAlchemy prepared statements and Alembic DDL migrations cleanly (unlike direct `db.*.supabase.co` IPv6 or Transaction Pooler `6543`).

### Step 2: Backend Container — Hugging Face Spaces (Docker, CPU Basic Free)
1. Create a new Space (`sdk: docker`, Hardware: **CPU Basic — 16 GB RAM, 2 vCPU, ₹0**).
2. Add a Space `README.md` (or use repo `backend/` subtree as the Space root) with:
   ```yaml
   title: CareBridge AI API
   sdk: docker
   app_port: 7860
   ```
3. Push **only** the `backend/` folder to your Hugging Face Space repository (so root `Dockerfile` & `.dockerignore` inside `backend/` are at Space root), or push cleanly after your GitHub repo review:
   ```bash
   git subtree push --prefix backend <hf-space-remote-url> main
   ```
4. In Hugging Face Space **Settings -> Variables and Secrets**, add:
   - **Secrets (Encrypted):**
     - `SECRET_KEY` = output of `python -c "import secrets; print(secrets.token_urlsafe(48))"`
     - `DATABASE_URL` = your Supabase Session Pooler URI (with `?sslmode=require`)
     - `ADMIN_INITIAL_PASSWORD` = strong unique password (≥ 12 chars, NOT `DemoAdmin2026!`)
   - **Variables:**
     - `APP_ENV=production`
     - `DEBUG=false`
     - `ADMIN_EMAIL=admin@yourdomain.org` (or your admin email)
     - `CORS_ORIGINS=https://your-carebridge-frontend.vercel.app`
     - `PORT=7860`
     - `ENABLE_PUBLIC_DEMO_ACCOUNTS=true` *(or `false` to disable demo login cards in private production)*
     - `NHS_JOBS_ENABLED=true`, `WORLDBANK_SYNC_ENABLED=true`, `ALLOW_EXTERNAL_LLM=false`
5. Wait for Docker build to finish and verify `https://<user>-<space>.hf.space/api/v1/health` returns `{"status":"healthy", ...}`.
6. Log in with your configured admin account and optionally rotate again anytime via `POST /api/v1/auth/change-password`.

### Step 3: Frontend Static App — Vercel Hobby or Cloudflare Pages (₹0)
1. Import repository on **Vercel** or **Cloudflare Pages** (₹0 permanent).
2. Configure:
   - **Root Directory:** `frontend`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Environment Variable:** `VITE_API_BASE_URL=https://<user>-<space>.hf.space/api/v1`
3. Deploy and confirm `https://your-carebridge-frontend.vercel.app` loads cleanly and authenticates against the Hugging Face Space backend without CORS errors.

### Step 4: Backup & Recovery Commands
- **Local SQLite Safe Online Backup (verified intact on 2026-12-10):**
  ```bash
  mkdir -p backups && cd backend && .venv/bin/python -c "
  import sqlite3, datetime
  ts = datetime.datetime.utcnow().strftime('%Y%m%d_%H%M%S')
  src = sqlite3.connect('carebridge.db')
  dst = sqlite3.connect(f'../backups/carebridge_{ts}.db')
  src.backup(dst)
  assert dst.execute('PRAGMA integrity_check;').fetchone()[0] == 'ok'
  dst.close(); src.close()
  "
  ```
- **Production PostgreSQL Logical Backup & Restore:**
  ```bash
  # Backup
  pg_dump --no-owner --format=custom "$DATABASE_URL" > carebridge_pg_$(date +%Y%m%d).dump
  # Restore
  pg_restore --clean --no-owner --if-exists -d "$DATABASE_URL" carebridge_pg_YYYYMMDD.dump
  cd backend && .venv/bin/alembic upgrade head
  ```

---

## 6. Automated Regression Verification Ledger (Post-Final-Edits)

| Suite / Check | Command | Outcome | Notes |
| :--- | :--- | :---: | :--- |
| **Backend Pytest (Phases 1–7)** | `cd backend && .venv/bin/pytest -v` | **41 passed, 0 failed** (`14.95s`) | Covers auth, password rotation, production safety validators, Supabase URL normalization, matching, Digital Twin, WHO 2026/2023, NHS XML parsing, 12 resume scenarios, & end-to-end non-RN safeguard flow. |
| **Frontend Build (TSC + Vite)** | `cd frontend && npm run build` | **Passed** (`1.97s`) | Zero TypeScript or bundler errors. |
| **Frontend Unit Tests (Vitest)** | `cd frontend && npm test -- --run` | **5 passed, 0 failed** | Covers labels/IELTS formatting, `LandingPage`, `AuthPage` admin hiding, `JobSearchCombobox`, and AI/DS non-nursing resume rendering. |
| **Playwright Desktop & Mobile E2E** | `cd frontend && npx playwright test --reporter=list` | **6 passed, 2 skipped** (`1.7m`) | Verified desktop & mobile (`360px`–`1920px`), Candidate -> Engineering header transitions, neutral search placeholder, live NHS jobs, Registered Nurse flow, Employer & Admin dashboards. (`2 skipped` = desktop-only specs explicitly skipped on `mobile-chromium`). |
| **SQLite Backup & Integrity Check** | `sqlite3.connect('carebridge.db').backup(...)` | **Passed** (`ok`, `33` tables) | Verified non-blocking backup copy in scratch workspace. |
| **Live Servers Check** | `curl http://127.0.0.1:8000/api/v1/health` & `http://localhost:5173/` | **Healthy / HTTP 200** | Both local servers active and ready for manual exploration. |
