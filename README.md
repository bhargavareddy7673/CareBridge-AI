# CareBridge AI

**CareBridge AI — Ethical Global Healthcare Workforce Intelligence and Career Digital Twin Platform**  
*Connecting Talent. Transforming Careers. Strengthening Healthcare.*

Built for the **FFE Engineering Innovation Challenge** (*Global Healthcare Talent Connect*).

---

## Key Innovations

1. **Career Digital Twin Studio:** Stateful what-if simulation engine (experience, language, licensing exams, specializations, budget, preparation timeline, target country) recomputing eligibility, pathways, and job readiness in real time while preserving the verified profile baseline.
2. **Healthcare Eligibility Knowledge Graph (NetworkX):** Source-backed directed dependency graph covering Registered Nurses targeting **United Kingdom (NMC)**, **Germany (*Anerkennung*)**, and **United Arab Emirates (DHA, DoH, MOHAP, SHA)** with official URLs, review dates, and explicit uncertainty markers.
3. **Multi-Objective Career Pathway Optimizer:** Dijkstra shortest-cost/time search + Pareto frontier comparison with budget/time infeasibility detection.
4. **Hybrid Explainable AI Matching & Resume NLP:** PyMuPDF + spaCy (`en_core_web_sm`) extraction with mandatory review + `all-MiniLM-L6-v2` semantic ranking strictly separated from deterministic eligibility gates and benchmarked against TF-IDF.
5. **Ethical Safeguards, Fraud Screening & Integrity Vault:** Complete 55-country **WHO Health Workforce Support & Safeguards List (2023)** compliance engine (non-discriminatory toward individuals), explainable listing fraud-risk screening, SHA-256 tamper-evident Credential Vault, and citation-grounded Career Assistant with explicit abstention.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Recharts, Vitest, Playwright
- **Backend:** Python 3.11, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2, PyMuPDF, spaCy, Sentence Transformers (`all-MiniLM-L6-v2`), Scikit-learn, NetworkX, Pytest
- **Database:** SQLite (local zero-cost demo) / PostgreSQL & Supabase compatible

---

## Quick Start

See [USER_GUIDE.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/USER_GUIDE.md) for installation & walkthrough, and [DEPLOYMENT.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/DEPLOYMENT.md) for Docker Compose & cloud setup.

## Project Documentation Index

- [PROJECT_PRD.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/PROJECT_PRD.md) — Product requirements & user roles
- [ARCHITECTURE.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/ARCHITECTURE.md) — System & module architecture
- [ER_DIAGRAM.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/ER_DIAGRAM.md) — 27-table 3NF ER diagram & data dictionary
- [API_DOCS.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/API_DOCS.md) — REST API reference
- [AI_ALGORITHMS.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/AI_ALGORITHMS.md) — Mathematical & algorithmic specifications
- [EVALUATION_REPORT.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/EVALUATION_REPORT.md) — Reproducible empirical benchmark metrics
- [DATA_SOURCES.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/DATA_SOURCES.md) — Authoritative source URLs & synthetic dataset manifest
- [SECURITY_PLAN.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/SECURITY_PLAN.md) — Security controls, RBAC & privacy architecture
- [TEST_PLAN.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/TEST_PLAN.md) — Pytest, Vitest & Playwright QA matrix
- [DECISIONS.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/DECISIONS.md) — Engineering decisions log
- [LIMITATIONS.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/LIMITATIONS.md) — Explicit scope & prototype limitations
- [DEMO_WALKTHROUGH.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/DEMO_WALKTHROUGH.md) — 8-step competition demonstration script
- [PRESENTATION.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/PRESENTATION.md) & [TECHNICAL_QA.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/TECHNICAL_QA.md) — Pitch deck & technical defense prep
- [TASK_TRACKER.md](file:///Users/bhargavareddykandukuri/Desktop/CareBridge-AI/TASK_TRACKER.md) — Live phase & QA progress tracker
