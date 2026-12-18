# CareBridge AI — 50 Viva Questions & Complete Answers

1. **What problem does CareBridge AI solve?** It bridges international healthcare professionals and employers by combining explainable AI job matching with deterministic statutory licensing verification across the UK, Germany, and UAE.
2. **Why choose CPU-only PyTorch?** It eliminates GPU hosting costs on Azure Container Apps (`$0` idle) while keeping `all-MiniLM-L6-v2` query inference at ~30 ms.
3. **Why combine MiniLM, TF-IDF, and skill overlap?** TF-IDF excels on exact clinical terms (`1.00` P@5), MiniLM captures semantic paraphrases (`0.35` P@5), and the hybrid normalized ranker reaches `0.45` P@5.
4. **Can a high AI match score bypass missing licensing?** No. Statutory licensing gates (`ELIGIBLE`, `PARTIALLY_ELIGIBLE_PENDING`, `INELIGIBLE`) are deterministic and strictly separated from semantic similarity.
5. **How is UK NMC English proficiency validated?** IELTS `7.0` overall with `>=7.0` in Listening, Reading, Speaking and `>=6.5` in Writing (or OET `B` / `C+` Writing).
6. **How are German nursing recognition pathways modeled?** Evaluates `Anerkennung` / `Kenntnisprüfung` / `Anpassungslehrgang` and B2 German language requirements.
7. **How are UAE healthcare regulators distinguished?** Separates Dubai (`DHA`), Abu Dhabi (`DoH`), and Northern Emirates (`MOHAP`) registration vs. active professional licensing.
8. **How does the Pathway Optimizer work?** Models licensing steps as a directed acyclic graph and applies NetworkX Dijkstra shortest-path and Pareto frontier optimization (`25/25` = 100%).
9. **What happens when a candidate has an impossible budget?** The Pathway Optimizer detects infeasibility (`100%` detection accuracy) and reports the exact cost/prerequisite gap rather than fabricating a route.
10. **Does the Career Digital Twin modify the real profile?** No. Simulations run in isolated scenarios and never overwrite the candidate's verified profile without an explicit save action.
11. **How is PDF resume extraction implemented?** PyMuPDF (`fitz`) extracts text in memory, and `spaCy` (`en_core_web_sm`) + clinical regex extract skills, qualifications, and experience for mandatory human review.
12. **How was the Android Chrome upload bug fixed?** Materialized `content://` `File` objects into an in-memory `Blob` via `file.arrayBuffer()` before `FormData` + idempotent retry in `client.ts`.
13. **Why restrict automatic retries to idempotent endpoints?** To prevent duplicate registrations, job applications, credential uploads, or deletions on transient network errors.
14. **How are shared demo accounts isolated?** `is_demo=True` accounts are blocked (`403 Forbidden`) from uploading credentials/resumes, reviewing real users, or deleting accounts.
15. **How is document privacy enforced?** Private Supabase Storage bucket (`public=False`), SHA-256 integrity hashing, `401` for unauthenticated requests, and `403` for cross-account access.
16. **How is password security implemented?** `bcrypt` hashing with per-user salts and `ADMIN_INITIAL_PASSWORD` rotated and stored as an Azure Container Apps secret.
17. **How are revoked JWTs invalidated?** Each user has a `token_version` integer in PostgreSQL; password changes increment `token_version`, immediately invalidating prior tokens.
18. **How is API abuse prevented?** Thread-safe sliding-window rate limiters (`40/60s` auth, `25/60s` uploads, `20/60s` live analyzer) plus `MAX_UPLOAD_SIZE_MB=10`.
19. **How does Jooble integration respect free-tier quotas?** Enforces `JOOBLE_DAILY_QUOTA=100` requests/day per regional key (`UK`, `DE`, `AE`) with persistent tracking in PostgreSQL.
20. **Why is NHS Jobs redistribution disabled in production?** `ENABLE_PUBLIC_LIVE_FEED_REDISTRIBUTION=false` respects feed redistribution terms while preserving official portal links and the pasted-job analyzer.
21. **How are candidate resumes protected from external job APIs?** Candidate resumes and personal data are never sent to Jooble; only generic role/location queries are used.
22. **How is Azure cost controlled?** `Azure for Students` (`SpendingLimit=On`), `minReplicas=0`, `maxReplicas=1`, `1.0` vCPU, `2.0 GiB` RAM, and `--logs-destination none`.
23. **How is container security verified?** Trivy (`--severity CRITICAL,HIGH --ignore-unfixed`) reported `0` fixable CVEs in both Debian 13.8 and Python packages on `v1.3`.
24. **Why use a non-root user in Docker?** Running as `appuser` limits blast radius if an application-level vulnerability is ever exploited.
25. **How is database schema evolution managed?** Alembic migrations (`alembic upgrade head` on container startup) against Supabase PostgreSQL 17.12 (`33` tables).
26. **What is `normalize_clinical_text()`?** Normalizes UK/US spelling (`haemodialysis`/`hemodialysis`, `paediatric`/`pediatric`), expands clinical abbreviations (`ICU`, `A&E`, `NICU`), and strips simple negative-experience clauses.
27. **What are the hybrid ranker weights?** `0.55 * semantic_similarity + 0.25 * tfidf_similarity + 0.20 * skill_overlap`.
28. **What is the Career Assistant's grounding accuracy?** `7/8` (`87.5%`) on the evaluation suite, with source citations and abstention on unsupported claims.
29. **How does the system handle non-nursing resumes?** Flags `domain_supported_for_licensing=False` (`ASSESSMENT_UNAVAILABLE`) and blocks RN-only job applications.
30. **How are duplicate job applications prevented?** Backend checks existing `(profile_id, job_id)` applications and rejects closed/flagged vacancies.
31. **How is employer organization isolation enforced?** Employers can only manage jobs and review applicants belonging to their own approved organization.
32. **What happens when a user deletes their account?** `DELETE /api/v1/auth/me` permanently removes the user, profile, credentials, and associated storage objects.
33. **What is the peak runtime memory of the container?** `809,860 kB` (~791 MB RSS) with `torch 2.10.0+cpu`, `spacy`, `MiniLM`, and FastAPI loaded, fitting comfortably within `2.0 GiB` RAM.
34. **What is the cold-start behavior on Azure?** `minReplicas=0` scales to zero when idle (`$0`) and wakes on the first HTTPS request in ~15–25 seconds.
35. **How is rollback supported on Azure?** Previous immutable digests (`v1.0`, `v1.1`, `v1.2`) are preserved on Docker Hub for instant `az containerapp update` rollback.
36. **What frontend stack is used?** React 19, TypeScript, Vite 6, Tailwind CSS, and Recharts, served as static assets from `/app/static`.
37. **How is TypeScript type safety enforced?** `tsc -b && vite build` runs on every frontend build and Docker build.
38. **How many backend tests pass?** `45/45` `pytest` tests pass using isolated `tmp_path` SQLite databases and synthetic fixtures.
39. **How is WHO ethical recruitment supported?** Highlights WHO Health Workforce Support and Safeguards List countries and separates individual applications from active international recruitment.
40. **What is the difference between sample, employer, and live jobs?** Sample jobs are synthetic fixtures, employer jobs are posted by approved orgs, and live jobs come from Jooble UK/DE/AE with external `Apply on Site` links.
41. **How does the system prevent SQL injection?** SQLAlchemy ORM parameterized queries throughout; no raw string-interpolated SQL.
42. **How are secrets kept out of Docker images?** Secrets are injected at runtime via Azure Container Apps `--secrets` and `secretref:` env vars; verified with `0` secret hits across all image layers.
43. **What is the current production image digest?** `docker.io/bhargava76/carebridge-ai@sha256:8dfa382f293678739fbd734aa5e3b3bb4e305b2e87e7ab01e82157cb60926055` (`v1.3`).
44. **What is the verified public URL?** `https://carebridge-ai.wittymushroom-dfd54f55.eastasia.azurecontainerapps.io/`.
45. **What are the main limitations of the current evaluation?** The paraphrase stress split has 8 held-out queries (expanding to 50+ is future work), and Career Assistant grounding is `7/8`.
46. **Why not use an external LLM API like GPT-4?** External LLMs incur per-token costs and privacy risks; CareBridge AI runs 100% locally on CPU at `$0` marginal AI cost.
47. **How is `scikit-learn` TF-IDF configured?** `TfidfVectorizer(ngram_range=(1, 2), stop_words="english")` with cosine similarity.
48. **What happens if a candidate uploads a non-PDF file?** `extract_pdf_text()` rejects invalid/non-PDF files with `400 Bad Request`.
49. **How is frontend accessibility/responsiveness verified?** Tested at desktop (`1280x800`) and mobile (`390x844`) viewports with `0` horizontal overflow.
50. **What is the future scope of CareBridge AI?** Expanding the paraphrase benchmark to 50+ queries, adding multi-language clinical NER (German/Arabic), and supporting additional healthcare professions.
