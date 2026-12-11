# CareBridge AI

**CareBridge AI — Ethical Global Healthcare Workforce Intelligence and Career Digital Twin Platform**  
*Connecting Talent. Transforming Careers. Strengthening Healthcare.*

CareBridge AI helps Registered Nurses, healthcare employers, and regulators navigate international healthcare mobility using explainable AI job matching, deterministic statutory licensing checks, multi-objective career pathway optimization, and WHO 2026 ethical recruitment safeguards — built to run at **₹0 additional cost** using local CPU AI models (`all-MiniLM-L6-v2` + `spaCy`).

---

## Core Capabilities

- **Consumer-Friendly Job Discovery & Pasted-Job Analyser:** Intelligent search with synonym/typo tolerance, saved jobs, sample vacancies, official international job portal links (NHS Jobs UK, Germany BA Jobsuche, UAE hospital portals), and a zero-cost pasted-job description analyser.
- **Unified Career Plan & Career Digital Twin:** Combines UK (NMC), Germany (*Anerkennung*), and UAE (DHA, DoH, MOHAP, SHA) licensing checklists, Dijkstra/Pareto pathway comparisons (*Save Money*, *Save Time*, *Balanced Plan*), and hypothetical *Explore My Future Career* simulations.
- **Profession-Aware Resume Extraction:** In-memory PyMuPDF + spaCy resume parser that classifies 9 professions, separates technical skills and academic projects from clinical nursing experience, and enforces backend safeguards for non-nursing profiles.
- **Responsible Recruitment & Credential Integrity:** Active **36-country WHO 2026 Health Workforce Support & Safeguards List** alongside the 55-country 2023 historical baseline, listing fraud-risk screening, SHA-256 tamper-evident document hashing, and citation-grounded Career Assistant with explicit abstention.

---

## Architecture & Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Recharts, Vitest, Playwright
- **Backend:** Python 3.11, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2, PyMuPDF, spaCy (`en_core_web_sm`), Sentence Transformers (`all-MiniLM-L6-v2`), Scikit-learn (TF-IDF baseline), NetworkX, Pytest
- **Database:** SQLite (local development) / PostgreSQL (`psycopg` v3, Supabase Session Pooler or Neon Free)

---

## Measured Evaluation & Performance Results

- **Automated Test Suites:** `41` backend Pytest tests passing, `5` frontend Vitest unit tests passing, and `6` Playwright desktop/mobile E2E suites passing (`360px`–`1920px` zero horizontal overflow).
- **Local Runtime Footprint:** `all-MiniLM-L6-v2` cold boot `2.93 s`, `482.6 MB` RSS after load, `660.3 MB` peak RSS during batch encoding, `16.1 ms` cached repeat evaluation across 49 vacancies.

---

## Local Installation & Quick Start

### 1. Backend (FastAPI + SQLite)
```bash
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m spacy download en_core_web_sm
alembic upgrade head
python scripts/generate_synthetic_data.py --seed 42 --seed-db
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api/*` requests to `http://127.0.0.1:8000`.

---

## Zero-Cost Cloud Deployment (GitHub + Supabase + Hugging Face Docker Spaces)

1. **Create a GitHub Repository:** Push the repository (`.gitignore` excludes `.env`, `carebridge.db`, `.venv/`, `node_modules/`, and `storage/uploads/`).
2. **Create a Persistent PostgreSQL Database (Supabase Free / Neon Free):**
   - On Supabase Free, copy the **Session Pooler (port `5432`, IPv4-compatible)** URI (`postgresql://postgres.<REF>:<PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres?sslmode=require`).
3. **Create a Hugging Face Docker Space (CPU Basic Free — 16 GB RAM, ₹0):**
   - Select **Docker** SDK (`app_port: 7860`). The root `Dockerfile` builds both the React SPA and FastAPI backend into a single container.
   - Set **Encrypted Secrets:** `SECRET_KEY` (≥ 32 random chars), `DATABASE_URL`, `ADMIN_INITIAL_PASSWORD` (≥ 12 chars, not `DemoAdmin2026!`).
   - Set **Variables:** `APP_ENV=production`, `DEBUG=false`, `PORT=7860`, `ENABLE_PUBLIC_LIVE_FEED_REDISTRIBUTION=false`, `ALLOW_EPHEMERAL_UPLOADS=false`.

See [FINAL_AUDIT_REPORT.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/FINAL_AUDIT_REPORT.md) and [DEPLOYMENT_ZERO_COST.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/DEPLOYMENT_ZERO_COST.md) for backup/restore commands and operational caveats.
