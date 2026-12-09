# REST API Documentation — CareBridge AI (`/api/v1`)

Interactive OpenAPI / Swagger documentation is automatically served at `http://localhost:8000/docs` when running the FastAPI backend.

## Authentication & Privacy (`/api/v1/auth`)
- `POST /auth/register` — Register candidate or employer account (bcrypt password hash + JWT).
- `POST /auth/login` — Authenticate and receive Bearer JWT token.
- `GET /auth/me` — Retrieve authenticated user context.
- `GET /auth/demo-accounts` — List clearly labeled synthetic demo accounts.
- `DELETE /auth/me` — Permanently delete non-demo user account, profile, and uploaded files.

## Reference Data (`/api/v1/reference`)
- `GET /reference/countries` — List countries with WHO 2023 Safeguard flags (`?safeguard_only=true` returns all 55 listed countries).
- `GET /reference/jurisdictions` — List jurisdictions & authorities (UK-NMC, DE-FED, AE-DHA, AE-DOH, AE-MOHAP, AE-SHA).
- `GET /reference/skills` — Clinical skill taxonomy.
- `GET /reference/ethical-rules` & `GET /reference/fraud-indicators` — Active ethical and fraud risk definitions.

## Profiles & Smart Resume Intelligence (`/api/v1/profiles`)
- `GET /profiles/me` & `PUT /profiles/me` — Retrieve/update candidate profile.
- `POST /profiles/me/resume/extract` — Upload PDF resume (`<= 10 MB`), extract text via PyMuPDF + spaCy NLP (`unverified_extracted` staging).
- `GET /profiles/sample-resumes` & `GET /profiles/sample-resumes/{filename}` — Download synthetic demo PDF resumes.

## Jobs, Hybrid AI Matching & ATS (`/api/v1/jobs`, `/api/v1/applications`)
- `GET /jobs` — Filter open vacancies (`country_iso`, `jurisdiction_code`, `specialty`, `search`).
- `GET /jobs/matched` — Candidate Hybrid AI job matching (`all-MiniLM-L6-v2` semantic similarity + TF-IDF baseline + deterministic eligibility status).
- `GET /jobs/{job_id}/evaluate` — Full fit and gap breakdown for one vacancy.
- `POST /jobs` & `PATCH /jobs/{job_id}` — Employer vacancy management with automatic rule-based fraud screening.
- `GET /jobs/employer/candidates` — Explainable candidate search (non-discriminatory).
- `POST /applications`, `GET /applications/me`, `GET /applications/employer`, `PATCH /applications/{id}/status` — Role-scoped ATS with full history.

## Flagship Innovation (`/api/v1/innovation`)
- `GET /innovation/knowledge-graph` — Directed NetworkX regulatory graph with coordinates & provenance.
- `GET /innovation/knowledge-graph/prerequisites/{code}` — Topological prerequisite chain.
- `POST /innovation/pathway-optimizer` — Dijkstra single-objective + Pareto multi-objective pathway search & feasibility diagnostics.
- `GET /innovation/digital-twin/baseline` — Verified baseline profile & 6-jurisdiction eligibility matrix.
- `POST /innovation/digital-twin/simulate` — Stateful what-if simulation returning `before`, `after`, and `delta`.
- `POST /innovation/digital-twin/scenarios`, `GET /innovation/digital-twin/scenarios`, `DELETE /innovation/digital-twin/scenarios/{id}`, `POST /innovation/digital-twin/reset` — Scenario persistence & reset.
- `GET /innovation/skill-gaps` — Clinical skill & statutory gap report.

## Trust, Ethics, Credentials, Assistant & Simulator (`/api/v1/trust`, `/api/v1/admin`)
- `GET /trust/ethics/overview` & `GET /trust/ethics/employer` — WHO Safeguards 2023 alerts & compliance prompts.
- `POST /trust/credentials/upload`, `GET /trust/credentials/me`, `GET /trust/credentials/{id}/integrity` — SHA-256 integrity-verified credential vault.
- `POST /trust/assistant/ask` — Evidence-grounded local semantic RAG with citations & abstention.
- `POST /trust/workforce-simulator` — Employer workforce readiness & training-uplift simulator.
- `GET /admin/overview`, `GET /admin/organizations`, `PATCH /admin/organizations/{id}/verify`, `GET /admin/credentials`, `POST /admin/credentials/{id}/review`, `GET /admin/flagged-jobs`, `GET /admin/audit-logs`, `GET /admin/evaluation-report` — Admin governance & evaluation APIs.
