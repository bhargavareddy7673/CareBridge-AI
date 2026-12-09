# Implementation Plan — CareBridge AI

## Phase 0 — Planning and Environment (Current)
- Inspect hardware/OS/runtime (macOS arm64, 8 GB RAM, Python 3.11.17, Node v26.13.0).
- Create `.gitignore`, `.env.example`, and all 10 planning documents.
- Initialize backend Python 3.11 virtual environment and verify ML/NLP dependencies.
- Initialize frontend React + Vite + TypeScript + Tailwind project.

## Phase 1 — Application Foundation
- Design normalized SQLAlchemy models (3NF) and Alembic initial migration.
- Implement JWT authentication, bcrypt password hashing, RBAC (`candidate`, `employer`, `admin`), and audit logging.
- Build public landing page, auth flows, demo role switcher, and role-specific dashboard shells with clean navy/white/teal UI.
- Verify auth, RBAC, and health endpoints via Pytest.

## Phase 2 — Recruitment Core
- Implement PyMuPDF + spaCy/rule-based Smart Resume Intelligence with human-in-the-loop review UI.
- Implement Employer organization profiles & vacancy CRUD.
- Implement Hybrid AI Job Matching (`all-MiniLM-L6-v2` semantic similarity + TF-IDF baseline + deterministic eligibility rule separator).
- Implement Application Tracking System with status history, timestamps, and strict access controls.

## Phase 3 — Flagship Innovation (Highest Priority)
- Implement NetworkX Healthcare Eligibility Knowledge Graph for UK (NMC), Germany (Anerkennung), and UAE (DHA, DoH, MOHAP, SHA) with official source URLs, review dates, and uncertainty flags.
- Implement Career Pathway Optimizer (Dijkstra single-objective + Pareto multi-objective constrained search + infeasible handling).
- Implement Career Digital Twin Engine (baseline vs. simulated deltas, recomputation of eligibility/pathways/jobs, save/compare/reset).
- Build interactive Digital Twin Studio, Knowledge Graph visualizer, Pathway Optimizer UI, and Skill Gap Analysis page.

## Phase 4 — Trust and Social Impact
- Implement WHO Safeguards List (2023) Ethical Recruitment Intelligence engine and dashboard.
- Implement explainable Recruitment Fraud Risk Screening.
- Implement Credential Vault & human verification workflow with SHA-256 integrity hashing.
- Implement Evidence-Grounded Career Assistant (semantic RAG over verified corpus, strict abstention when unverified).
- Implement Employer Workforce Simulator.

## Phase 5 — Data and Evaluation
- Create reproducible seeded generator for 500 synthetic professional profiles, 200 synthetic vacancies, and 50+ independent career pathway & eligibility evaluation cases.
- Implement evaluation suite (`scripts/run_evaluation.py`) comparing TF-IDF vs. `all-MiniLM-L6-v2` (Precision@K, Recall@K, NDCG@K, latency), eligibility rule accuracy, pathway optimization checks, and RAG retrieval precision.
- Surface real evaluation metrics and charts on the AI Evaluation Dashboard.

## Phase 6 — Quality Assurance
- Run comprehensive Pytest backend suite, Vitest frontend unit tests, and Playwright E2E desktop + mobile journeys.
- Conduct security, privacy, accessibility, and performance reviews.
- Fix all reproducible defects and record actual outputs.

## Phase 7 — Deployment Preparation
- Create production-ready `Dockerfile`s, `docker-compose.yml`, GitHub Actions CI workflow, and deployment guide.

## Phase 8 — Competition Documentation
- Finalize `README.md`, installation/user guides, architecture & ER diagrams, API docs, AI algorithm explanations, evaluation report, demo walkthrough, presentation content, and Q&A prep.
