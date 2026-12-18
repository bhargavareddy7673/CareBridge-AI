# CareBridge AI — B.Tech Major Project Report

## Abstract
CareBridge AI is a zero-cost, cloud-deployed healthcare career intelligence platform supporting Registered Nurses seeking roles in the United Kingdom, Germany, and the United Arab Emirates. It integrates CPU-only Sentence Transformers (`all-MiniLM-L6-v2`), TF-IDF, spaCy NER, a deterministic regulatory eligibility engine, a NetworkX-based Career Digital Twin and Pathway Optimizer, and live Jooble regional job feeds.

## 1. Problem Statement & Objectives
- Eliminate opaque job matching by separating semantic relevance from statutory licensing eligibility.
- Provide deterministic, source-cited guidance for UK NMC, Germany Anerkennung, and UAE DHA/DOH/MOHAP.
- Protect candidate privacy with private document storage, read-only demo isolation, and `DELETE /api/v1/auth/me`.

## 2. System Architecture & Methodology
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS (`/app/static`).
- **Backend:** FastAPI, SQLAlchemy 2.0, Alembic, Uvicorn (`PORT=7860`).
- **Database & Storage:** Supabase PostgreSQL 17.12 (`33` tables) and private Supabase Storage (`carebridge-credentials`).
- **AI/ML:** `all-MiniLM-L6-v2` (384-d), `TfidfVectorizer(1,2)`, `normalize_clinical_text()`, `spacy` (`en_core_web_sm`), NetworkX Dijkstra/Pareto.

## 3. Experimental Results
- **Structured Retrieval (30 queries, 186 vacancies):** TF-IDF P@5 `1.00`, nDCG@10 `0.7934` (`13.42 ms`); MiniLM P@5 `0.98`, nDCG@10 `0.7822` (`30.42 ms`).
- **Paraphrase Stress Split (8 held-out queries):** TF-IDF `0.275`, MiniLM `0.35`, **Hybrid Normalized Ranker `0.45`**.
- **Deterministic & Grounding:** Eligibility `60/60` (`100%`), Pathway Optimizer `25/25` (`100%`), Career Assistant Grounding `7/8` (`87.5%`).
- **Regression & Security:** `45/45` `pytest` passing, `npm run build` passing, Trivy `--ignore-unfixed` `0` fixable HIGH/CRITICAL CVEs.

## 4. Deployment & Limitations
- **Production URL:** `https://carebridge-ai.wittymushroom-dfd54f55.eastasia.azurecontainerapps.io/` (`v1.3`, `sha256:8dfa382f293678739fbd734aa5e3b3bb4e305b2e87e7ab01e82157cb60926055`).
- **Limitations:** Paraphrase benchmark has 8 queries (expanding to 50+ is future work); Career Assistant grounding is `7/8`.
