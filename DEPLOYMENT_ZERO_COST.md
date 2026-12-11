# CareBridge AI — Zero-Cost Operation, Hosting & Sustainability Runbook (₹0 Target)

This runbook documents how to run, monitor, back up, and deploy **CareBridge AI independently of any local MacBook or Antigravity subscription** while keeping recurring expenditure at **₹0**.

---

## 1. Measured Backend Resource Footprint (Observed on 2026-12-10)

Measured directly on the local Python 3.11 + FastAPI + PyTorch (`all-MiniLM-L6-v2`) runtime (`carebridge.db` at 1.95 MB, evaluating 49 live NHS Jobs vacancies):

| Metric | Observed Measurement | Engineering Implication |
| :--- | :---: | :--- |
| Model cold boot (`get_embedding_model()`) | **2.93 s** (`2.37 s` CPU time) | Loads cleanly during FastAPI lifespan startup |
| Resident memory right after model load (`ru_maxrss`) | **482.6 MB** | Tightly close to 512 MB hobby containers |
| Peak memory during MiniLM batch encoding (`ru_maxrss`) | **660.3 MB** | Exceeds 512 MB RAM containers without swap or ONNX |
| First-pass semantic + TF-IDF evaluation (49 live jobs) | **303.8 ms** | Warmed vector cache reduces repeat calls sharply |
| Cached repeat semantic + TF-IDF evaluation (49 live jobs) | **16.1 ms** average | Fast interactive search & filter updates |
| CPU time for 11 batch matching passes | **0.78 s** | Lightweight on 1–2 vCPU shared tiers |
| Current SQLite database size (`backend/carebridge.db`) | **1.95 MB** | Fits trivially inside free-tier storage limits |

> **Honest Hardware Reality Check:** Because the local embedding model (`all-MiniLM-L6-v2` + PyTorch) reaches **~660 MB peak RSS**, a **512 MB RAM** container (e.g., Render Web Service Free 512 MB) risks Out-Of-Memory (OOM) crashes unless swapped or switched from full PyTorch to an **ONNX Runtime (`optimum` / `onnxruntime`)** INT8 model (~180–250 MB RSS). Plan for at least **1 GB RAM** when running full PyTorch locally, or convert to ONNX before deploying on 512 MB containers.

---

## 2. Live Vacancy & Workforce Data Sources (Cost & Quotas)

| Source / Service | Provider Key | Auth / Cost | Rate Limits & Quotas | Attribution & Storage Notes |
| :--- | :--- | :--- | :--- | :--- |
| **NHS Jobs Self-Serve XML Feed** | `nhs_jobs` | **₹0 permanently** (no API key) | Respectful 6h background polling (`NHS_JOBS_MAX_PAGES=4`) | Links directly via `apply_url` (`jobs.nhs.uk`); never auto-submits user files |
| **World Bank Open Data / WHO NHWA** | `worldbank_nhwa` | **₹0 permanently** (no API key) | Cached 24h (`SH.MED.NUMW.P3`, `SH.MED.PHYS.ZS`, `SH.UHC.SRVS.CV.XD`) | National worker density indicators (not live job openings); displays reporting year |
| **Zero-Cost Pasted Job Analyzer** | Local endpoint (`/live-jobs/analyze-pasted`) | **₹0 permanently** (100% local MiniLM + rules) | Rate-limited at 20 req/min per IP | Allows instant analysis of any external hospital advert (Mediclinic, Cleveland Clinic, etc.) |
| **Official Career Portals Links** | Static curated directory | **₹0 permanently** | Direct outbound user navigation | Covers NHS Jobs (UK), BA Jobsuche / Make it in Germany (DE), Mediclinic ME & Cleveland Clinic Abu Dhabi (UAE) |
| **Adzuna Job Search API** *(Optional)* | `adzuna` | Free developer tier (`ADZUNA_APP_ID`, `ADZUNA_APP_KEY`) | Daily cap configurable (`ADZUNA_DAILY_QUOTA=25`) | Visible `"Powered by Adzuna"` attribution + `redirect_url`; review Adzuna commercial terms after initial evaluation |
| **Jooble REST API (UK / DE / AE)** *(Optional)* | `jooble_uk`, `jooble_de`, `jooble_ae` | Free per-country API key (`JOOBLE_API_KEY_*`) | **100 requests/day per key**, resets `00:00 UTC` | Guarded automatically by `LiveProviderState` quota counter |
| **Germany BA Jobsuche** *(Disabled default)* | `arbeitsagentur` | Requires approved BA institutional client key | Disabled unless `BA_JOBSUCHE_ENABLED=true` & key set | Automated unauthenticated requests return HTTP 403; linked officially instead |

### Environment Setup for Optional Feeds
Copy `backend/.env.example` to `backend/.env` and **never commit secrets or real keys to Git**:
```bash
# Permanent ₹0 defaults
NHS_JOBS_ENABLED=true
WORLDBANK_SYNC_ENABLED=true
LIVE_SYNC_INTERVAL_HOURS=6

# Optional free keys (enable only if you obtain keys)
ADZUNA_ENABLED=false
ADZUNA_APP_ID=
ADZUNA_APP_KEY=
JOOBLE_ENABLED=false
JOOBLE_API_KEY_UK=
JOOBLE_API_KEY_DE=
JOOBLE_API_KEY_AE=
```

---

## 3. ₹0 Public Cloud Hosting & GitHub Student Developer Pack Options

> **Important Constraint:** Do NOT activate paid plans, add surprise auto-renewing billing, or purchase cloud resources without explicit approval. Always test local builds first.

| Component | Recommended ₹0 Option | Free Specs & Inactivity / Expiry Caveats | Verdict for CareBridge AI (660 MB Peak RSS) |
| :--- | :--- | :--- | :--- |
| **Frontend Static SPA** | **Cloudflare Pages** or **Vercel Hobby** or **Netlify Starter** | Global CDN, automatic HTTPS, custom domains; builds from `frontend/dist` (`npm run build`) at ₹0 permanently | **Ideal (₹0 forever)** |
| **Backend Container (No Card Option)** | **Hugging Face Spaces (Docker, CPU Basic)** | **16 GB RAM, 2 vCPU** at **₹0** permanently with no credit card; sleeps after **48 hours of zero web traffic** (~15–30s cold start); container local disk resets on rebuild unless using external DB | **Best ₹0 option for 660 MB MiniLM without credit card** |
| **Backend VM (Student Pack)** | **GitHub Student Developer Pack — Microsoft Azure for Students** or **DigitalOcean** | Azure Students provides **$100 credit for 12 months without a credit card** (`B1ms`/`B2s` VM w/ 2–4 GB RAM); DigitalOcean offers **$200 credit for 12 months** (card/PayPal identity verification required). **Expiry warning:** switches to paid or stops after 12 months / credit exhaustion! | **Good 12-month funded VM; migrate or downsize before expiry** |
| **Backend (Always Free VM)** | **Oracle Cloud Always Free (Ampere A1 ARM)** | Up to **4 OCPU / 24 GB RAM Always Free** (no sleep, no time expiration). **Tradeoff:** strict card-based identity verification at signup; regional ARM capacity can require retries | **Best permanent non-sleeping server if already verified** |
| **Not Recommended As-Is** | **Render Free Web Service** / **Railway Trial** | Render Free caps RAM at **512 MB** (sleeps after **15 min** inactivity; PyTorch `~660 MB` will OOM unless migrated to ONNX). Railway free trial grants temporary credits then pauses | **Only use Render 512 MB after converting MiniLM to ONNX (<250 MB RAM)** |
| **Persistent PostgreSQL** | **Neon Free Postgres** or **Supabase Free** | **Neon Free:** 0.5 GB storage, auto-suspends compute after 5 min idle, permanently free (no forced deletion). **Supabase Free:** 500 MB Postgres, **pauses entire project after 7 days of inactivity** on Free tier | **Prefer Neon Free or VM local disk + automated S3/Git backup over 7-day-pause DBs** |

---

## 4. Persistent Database Backup & Recovery (SQLite / PostgreSQL)

### 4.1 SQLite Safe Online Backup (Zero Downtime)
Do **not** copy `carebridge.db` with plain `cp` while Uvicorn is writing. Always use SQLite's online `.backup` API:

```bash
# Backup (safe while backend is running)
mkdir -p backups
cd backend
.venv/bin/python -c "
import sqlite3, datetime
ts = datetime.datetime.utcnow().strftime('%Y%m%d_%H%M%S')
src = sqlite3.connect('carebridge.db')
dst = sqlite3.connect(f'../backups/carebridge_{ts}.db')
src.backup(dst)
dst.close()
src.close()
print(f'Backed up cleanly to backups/carebridge_{ts}.db')
"

# Automated local/VM daily cron backup (keeps last 14 days)
# 0 2 * * * cd /path/to/CareBridge-AI/backend && .venv/bin/python -c "import sqlite3,time; s=sqlite3.connect('carebridge.db'); d=sqlite3.connect('../backups/carebridge_'+time.strftime('%Y%m%d')+'.db'); s.backup(d); d.close(); s.close()"
```

### 4.2 Restore Procedure
```bash
# 1. Stop FastAPI / Uvicorn server cleanly
# 2. Keep a safety copy of the broken database
cp backend/carebridge.db backend/carebridge.db.broken.$(date +%s)
# 3. Restore verified backup and apply migrations
cp backups/carebridge_YYYYMMDD_HHMMSS.db backend/carebridge.db
cd backend && .venv/bin/alembic upgrade head
```

### 4.3 Migrating to Managed PostgreSQL (Neon Free)
When moving off a single-VM SQLite file to stateless cloud containers (e.g., Hugging Face Spaces / Render):
1. Set `DATABASE_URL="postgresql+psycopg://USER:PASS@HOST/carebridge?sslmode=require"` in hosting secrets (with `psycopg[binary]` added to `requirements.txt`).
2. Run `.venv/bin/alembic upgrade head` once against the target database.
3. Back up logically with `pg_dump --no-owner --format=custom "$DATABASE_URL" > carebridge_pg.dump` and restore via `pg_restore --clean --no-owner -d "$DATABASE_URL" carebridge_pg.dump`.

---

## 5. Recurring Maintenance Checklist (Post-Competition)

- **Weekly (2 min):** Open Admin Dashboard -> **Live Sources** tab (`GET /api/v1/admin/live-sources`) to check NHS Jobs (`active_count`) and any quota or feed errors.
- **Quarterly:** Review regulatory source URLs in `backend/app/services/seed_reference.py` (`UK NMC`, `Germany Anerkennung`, `UAE DHA/DoH/MOHAP`, and `WHO Safeguards List`), updating fees/thresholds if authorities revise them.
- **Database Cleanup:** Expired vacancies stay marked `"expired"` automatically via `expire_closed_vacancies()`; prune old expired `live_vacancies` older than 90 days if storage nears free-tier caps.
- **Student Pack / Hosting Expiry:** Set a calendar reminder 30 days before any 12-month Student Pack credits expire so you are never billed unexpectedly.
