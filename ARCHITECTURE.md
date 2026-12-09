# System Architecture — CareBridge AI

## 1. High-Level Architecture

CareBridge AI uses a modular, layered client-server architecture optimized for local execution on Apple Silicon (CPU-only, 8 GB RAM) and containerizable for cloud deployment.

```text
+-------------------------------------------------------------------+
|                        Frontend (React + TS)                      |
|  Vite + Tailwind CSS + shadcn/ui + Recharts + Lucide + ReactFlow  |
|  - Digital Twin Studio   - Knowledge Graph Explorer               |
|  - Pathway Optimizer     - Hybrid Match Explorer                  |
|  - Employer Simulator    - Admin Evaluation & Audit               |
+---------------------------------+---------------------------------+
                                  | HTTPS / REST JSON (JWT Bearer)
                                  v
+-------------------------------------------------------------------+
|                     Backend API (FastAPI + Pydantic)              |
|  Auth & RBAC | Profiles | Resume NLP | Jobs & ATS | Credentials   |
|  Digital Twin Engine | Knowledge Graph | Optimizer | Ethics/Fraud |
|  Career Assistant RAG | Employer Simulator | Admin & Eval         |
+------+-------------------+-------------------+--------------------+
       |                   |                   |
       v                   v                   v
+--------------+  +------------------+  +---------------------------+
| SQLAlchemy   |  | Local AI/ML Core |  | Knowledge & Storage       |
| SQLite (dev) |  | all-MiniLM-L6-v2 |  | NetworkX Regulatory Graph |
| Postgres     |  | TF-IDF Baseline  |  | Local File Vault (SHA256) |
| (prod/Supa)  |  | spaCy + PyMuPDF  |  | Curated Regulatory Corpus |
+--------------+  +------------------+  +---------------------------+
```

## 2. Backend Module Layout (`backend/app/`)

- `core/`: Configuration (`config.py`), security/JWT/password hashing (`security.py`), database engine/session (`database.py`), audit logger (`audit.py`), rate limiter / abuse protection.
- `models/`: Normalized SQLAlchemy 2.0 ORM models targeting 3NF (`user.py`, `profile.py`, `regulatory.py`, `job.py`, `application.py`, `credential.py`, `digital_twin.py`, `ethics_fraud.py`, `audit.py`).
- `schemas/`: Strict Pydantic v2 request/response schemas.
- `services/`:
  - `resume_parser.py`: PyMuPDF text extraction + spaCy/pattern NLP structured extraction with confidence & unverified flags.
  - `matching_engine.py`: Sentence Transformer (`all-MiniLM-L6-v2`) semantic matcher + TF-IDF baseline + deterministic eligibility rule engine.
  - `knowledge_graph.py`: NetworkX directed acyclic/dependency graph of countries, jurisdictions, authorities, requirements, and milestones with provenance metadata.
  - `pathway_optimizer.py`: Dijkstra single-objective (min cost, min time) + Pareto-frontier constrained multi-objective search + feasibility & gap explanation.
  - `digital_twin.py`: Stateful simulation engine separating verified baseline from hypothetical mutations, recomputing eligibility, pathways, and job matches.
  - `ethics_engine.py`: WHO Safeguards List (2023) policy engine + World Bank indicator context + non-discrimination guardrails.
  - `fraud_screening.py`: Explainable rule-based recruitment listing risk scorer (distinguishing signals from confirmed fraud).
  - `credential_service.py`: File validation, SHA-256 integrity hashing, status lifecycle, human audit trail.
  - `career_assistant.py`: Semantic retrieval over curated regulatory documents with mandatory citations and abstention when evidence is lacking.
  - `workforce_simulator.py`: Employer scenario engine using real or labeled synthetic candidate pools.
- `api/v1/`: Modular FastAPI routers with dependency-injected RBAC (`require_role(...)`).

## 3. Frontend Architecture (`frontend/src/`)

- `api/`: Typed Axios/fetch client with JWT interceptor and error normalization.
- `context/`: AuthContext (role, user, demo switcher), Toast/Notification state.
- `components/`: Accessible reusable UI primitives (`Button`, `Card`, `Badge`, `Table`, `Modal`, `Tabs`, `Alert`, `EmptyState`, `LoadingState`, `GraphCanvas`, `ComparisonPanel`).
- `pages/`: Dedicated routes for all 20 required pages grouped by Public/Auth, Candidate Workspace, Employer Workspace, and Admin Workspace.

## 4. Database & Migrations

- Normalized SQLite database (`carebridge.db`) for zero-cost local demo, switchable to PostgreSQL/Supabase via `DATABASE_URL`.
- Alembic migrations manage schema evolution.
- Seed scripts populate official regulatory nodes, WHO safeguard countries, synthetic demo users, 500 synthetic professional profiles, 200 synthetic vacancies, and 50+ evaluation test cases.
