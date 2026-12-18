# CareBridge AI — System Architecture

## 1. High-Level Architecture
```mermaid
flowchart TB
    User["Candidate / Employer / Admin Browser (Desktop & Mobile)"] -->|HTTPS| ACA["Azure Container Apps: carebridge-ai (eastasia, 1 vCPU, 2 GiB, 0-1 replicas)"]
    subgraph Container["Single-Container Runtime (non-root appuser, Port 7860)"]
        FE["React 19 + Vite + TypeScript + Tailwind SPA (/app/static)"]
        BE["FastAPI + Uvicorn REST API (/api/v1)"]
        AI["CPU-Only AI Stack: all-MiniLM-L6-v2 + spaCy en_core_web_sm + TF-IDF + NetworkX"]
        FE -->|Same-Origin /api/v1| BE
        BE --> AI
    end
    BE -->|SQLAlchemy + Alembic| DB[("Supabase PostgreSQL 17.12")]
    BE -->|Private Bucket: public=False| ST[("Supabase Storage: carebridge-credentials")]
    BE -->|REST API (100 req/day/key)| JO["Jooble Regional APIs (UK, DE, AE)"]
```

## 2. Data Flow
1. **Authentication:** `POST /api/v1/auth/register` & `/login` → `bcrypt` hashing + HS256 JWT (`SECRET_KEY`, `token_version`).
2. **Resume Extraction:** `POST /api/v1/profiles/me/resume/extract` → in-memory `Blob` → PyMuPDF text extraction → spaCy NER + regex → human-in-the-loop review.
3. **Hybrid Matching & Licensing:** `GET /api/v1/jobs/matched` → `normalize_clinical_text()` → `0.55*MiniLM + 0.25*TF-IDF + 0.20*SkillOverlap` + deterministic statutory licensing gate (`ELIGIBLE` / `PARTIALLY_ELIGIBLE_PENDING` / `INELIGIBLE`).
4. **Digital Twin & Pathway Optimizer:** `GET /api/v1/innovation/digital-twin/baseline` & `POST /api/v1/innovation/pathway-optimizer` → NetworkX Dijkstra + Pareto frontier.
