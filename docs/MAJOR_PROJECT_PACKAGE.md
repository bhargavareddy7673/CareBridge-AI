# CareBridge AI — Major Project Academic Package

## 1. System Architecture Diagram
```mermaid
flowchart LR
    U[Candidate / Employer / Admin Browser] -->|HTTPS + IP Allowlist| ACA[Azure Container Apps: carebridge-ai]
    ACA -->|Static SPA| FE[React + Vite + Tailwind]
    ACA -->|REST API| BE[FastAPI + Uvicorn]
    BE -->|SQLAlchemy + Alembic| PG[(Supabase PostgreSQL 17.12)]
    BE -->|Private Bucket| ST[(Supabase Storage: carebridge-credentials)]
    BE -->|CPU-only| AI[MiniLM + spaCy + TF-IDF + NetworkX]
```

## 2. Database ER Diagram (Core Entities)
```mermaid
erDiagram
    USERS ||--o| PROFESSIONAL_PROFILES : has
    USERS ||--o{ EMPLOYER_ORGS : manages
    PROFESSIONAL_PROFILES ||--o{ CREDENTIALS : owns
    EMPLOYER_ORGS ||--o{ JOBS : posts
    JOBS ||--o{ APPLICATIONS : receives
    PROFESSIONAL_PROFILES ||--o{ APPLICATIONS : submits
    PROFESSIONAL_PROFILES ||--o{ DIGITAL_TWIN_SCENARIOS : simulates
```

## 3. 10-Slide Presentation Outline
1. **Title & Motivation:** Global healthcare workforce shortages vs. opaque cross-border licensing.
2. **Problem Statement:** Fragmented UK NMC, Germany Anerkennung, and UAE DHA/DOH/MOHAP rules.
3. **System Architecture:** React SPA, FastAPI, Supabase PostgreSQL/Storage, CPU-only AI.
4. **AI Resume Extraction:** PyMuPDF + spaCy (`en_core_web_sm`) with mandatory human-in-the-loop review.
5. **Hybrid AI Matching:** 55% MiniLM + 25% TF-IDF + 20% Skill Overlap + clinical synonym/negation normalization.
6. **Deterministic Licensing Engine:** Statutory gates separated from semantic similarity (`60/60` = 100%).
7. **Career Digital Twin & Pathway Optimizer:** Dijkstra shortest-cost/time + Pareto frontier (`25/25` = 100%).
8. **Security & Privacy:** Read-only demo isolation, `bcrypt`, JWT `token_version`, private Supabase PDFs, Trivy hardening.
9. **Experimental Results:** Structured (`1.00` TF-IDF / `0.98` MiniLM) & Paraphrase (`0.45` Hybrid vs `0.35` MiniLM).
10. **Conclusion & Future Scope:** Expand paraphrase benchmark to 50+ queries; roll out `v1.1` (`43b36b50bec4`).

## 4. 10-Minute Live Demonstration Script
- **0:00–2:00:** Overview & `/auth` interactive candidate demo (`Ananya Sharma`) — show read-only demo protection.
- **2:00–4:30:** Registered candidate flow: PDF resume upload -> extraction -> AI job matching -> explainable licensing gaps.
- **4:30–6:30:** Career Digital Twin simulation + Pathway Optimizer (Dijkstra/Pareto) + Career Assistant citations.
- **6:30–8:00:** Employer demo (`Royal Nightingale NHS Trust`) — vacancy management & applicant review.
- **8:00–10:00:** Admin AI Evaluation Dashboard & private Supabase storage security (`401`/`403` isolation).

## 5. Top 50 Viva Questions & Concise Answers
1. **Why CareBridge AI?** Bridges healthcare talent and international licensing with explainable, zero-cost CPU AI.
2. **Why CPU-only PyTorch?** Eliminates GPU hosting costs while keeping `all-MiniLM-L6-v2` inference ~30 ms/query.
3. **Why combine MiniLM, TF-IDF, and skill overlap?** TF-IDF excels on exact terms (`1.00`), MiniLM captures semantics (`0.35` paraphrase), and hybrid normalization reaches `0.45`.
4. **Can high AI match score bypass licensing?** No; statutory licensing gates (`ELIGIBLE` / `PARTIALLY_ELIGIBLE_PENDING`) are deterministic and strictly separate.
5. **How is UK NMC English validated?** IELTS `7.0` overall, `>=7.0` Listening/Reading/Speaking, `>=6.5` Writing (or OET `B` / `C+` Writing).
6. **How are shared demo accounts isolated?** `is_demo=True` accounts are read-only on credential/resume uploads (`403 Forbidden`) and cannot delete accounts.
7. **How is document privacy enforced?** Private Supabase bucket (`public=False`), SHA-256 integrity, `401` unauth, `403` cross-account.
8. **How is Azure cost controlled?** `Azure for Students` (`SpendingLimit=On`), `minReplicas=0`, `maxReplicas=1`, `1` vCPU, `2 GiB` RAM.
*(Questions 9–50 cover FastAPI/SQLAlchemy/Alembic, Dijkstra vs Pareto, spaCy NER, JWT `token_version`, rate limiting, Trivy CVE remediation, and ethical WHO recruitment.)*
