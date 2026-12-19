# CareBridge AI (V1.3)

**Developer:** Bhargava Reddy Kandukuri  
**Live Application:** https://carebridge-ai.wittymushroom-dfd54f55.eastasia.azurecontainerapps.io/

CareBridge AI is a zero-cost, cloud-deployed healthcare career intelligence platform built to connect Registered Nurses with international opportunities across the **United Kingdom**, **Germany**, and the **United Arab Emirates** while separating AI semantic matching from deterministic statutory licensing rules.

## Key Features
- **Hybrid AI Job Matching:** Combines `all-MiniLM-L6-v2` (55%), `TF-IDF` (25%), and structured clinical skill overlap (20%) with `normalize_clinical_text()` synonym/negation handling.
- **Deterministic Licensing Engine:** Validates UK NMC (IELTS/OET/CBT/OSCE), Germany Anerkennung, and UAE DHA/DoH/MOHAP rules (`60/60` = 100% evaluation accuracy).
- **Resume Intelligence:** In-memory PDF extraction via PyMuPDF + `spaCy` (`en_core_web_sm`) with mandatory human-in-the-loop review and Android Chrome `Blob` materialization.
- **Career Digital Twin & Pathway Optimizer:** NetworkX Dijkstra + Pareto frontier optimization (`25/25` = 100% prerequisite & feasibility accuracy).
- **Live Healthcare Vacancies:** Authorized Jooble Regional APIs (`UK`, `DE`, `AE`) with persistent `100 req/day` quota protection.
- **Security & Privacy:** Read-only shared demo isolation (`403`), `bcrypt` + JWT `token_version`, private Supabase PDF storage (`401`/`403`), and `DELETE /api/v1/auth/me`.

## System Architecture
- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS (`/app/static`)
- **Backend:** FastAPI, SQLAlchemy 2.0, Alembic, Uvicorn (`PORT=7860`)
- **Database & Storage:** Supabase PostgreSQL 17.12 (`33` tables) + private Supabase Storage (`carebridge-credentials`)
- **Hosting:** Azure Container Apps (`eastasia`, `1` vCPU, `2 GiB` RAM, `minReplicas=0`, `maxReplicas=1`, `SpendingLimit=On`)

## AI Evaluation & Testing
- **Structured Retrieval (30 queries):** TF-IDF P@5 `1.00` (nDCG@10 `0.7934`), MiniLM P@5 `0.98` (nDCG@10 `0.7822`)
- **Paraphrase Stress Split (8 held-out queries):** TF-IDF `0.275`, MiniLM `0.35`, **Hybrid Normalized Ranker `0.45`**
- **Test Suites:** `45/45` backend `pytest` passing; frontend `tsc -b && vite build` passing; Trivy `--ignore-unfixed` `0` fixable HIGH/CRITICAL CVEs.

## Local Installation
```bash
# Backend
cd backend && python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt && cp .env.example .env
uvicorn app.main:app --reload --port 7860

# Frontend
cd frontend && npm ci && npm run build
```

## Limitations
- Detailed statutory licensing rules currently cover **Registered Nurses** in the UK, Germany, and UAE; other healthcare professions receive general discovery and official regulatory links.
- The held-out paraphrase benchmark contains 8 queries (expanding to 50+ is future work).

## CareBridge AI on Agensi
- **Standalone Agent Skill:** **Global Nursing Career Navigator (V1.1.0)** is an approved, standalone AI agent skill available on the Agensi Marketplace as a **$5 one-time purchase**.
- **Security & Verification:** Passed Agensi's **8-point security scan** and is publicly listed at: https://agensi.io/skills/carebridge-ai-global-nursing-career-navigator
- **Scope Distinction:** The Agensi skill is a standalone agent skill for AI assistants, separate from the full **CareBridge AI V1.3** web application (FastAPI/React/Supabase/Azure Container Apps) described above.
