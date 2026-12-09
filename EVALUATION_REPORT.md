# Experimental AI Evaluation Report — CareBridge AI

**Generated:** 2026-12-08T13:16:43Z  
**Dataset Seed:** `42` (`backend/scripts/generate_synthetic_data.py` & `backend/scripts/run_evaluation.py`)  
**Machine:** Apple Silicon macOS (`arm64`), 8 GB RAM, CPU-only inference  

---

## 1. Hybrid Job Matching: `all-MiniLM-L6-v2` vs. TF-IDF Baseline

Evaluated across **30 retrieval queries** over **186 open synthetic healthcare vacancies** (with 14 intentional fraud-test listings excluded from open pool) using independently specified ground-truth relevance judgments (specialty + country target).

### Structured Tag Split (30 Queries)

| Metric | `all-MiniLM-L6-v2` | `TF-IDF (1–2 ngrams)` | Notes |
| :--- | :---: | :---: | :--- |
| **Precision@5** | 0.9800 | **1.0000** | Both models achieve high top-5 relevance when canonical specialty labels are present. |
| **Precision@10** | 0.9500 | **1.0000** | Exact lexical overlap gives TF-IDF a slight edge on structured taxonomy fields. |
| **Recall@5** | 0.2199 | **0.2235** | ~22–24 relevant vacancies exist per specialty; `@5` caps maximum recall. |
| **Recall@10** | 0.4291 | **0.4469** | — |
| **NDCG@5** | 0.7087 | **0.7188** | Graded relevance (2 = specialty+country, 1 = specialty only). |
| **NDCG@10** | 0.7758 | **0.7934** | — |
| **Mean Query Latency** | 32.98 ms | **13.82 ms** | Corpus index encoding (`5,107.14 ms`) runs once at startup/cache. |

### Paraphrase / Vocabulary-Mismatch Stress Split (8 Queries)

When queries omit exact specialty/job-title strings and describe clinical ward duties using natural-language paraphrases (e.g., *"intubated ventilated patients with septic shock and arterial blood oxygen titration"*):

| Metric | `all-MiniLM-L6-v2` | `TF-IDF Baseline` |
| :--- | :---: | :---: |
| **Precision@5** | **0.3500** (+27.3% relative) | 0.2750 |

**Transparent Investigation Conclusion:** TF-IDF outperforms dense embeddings on clean structured tags and runs faster (`13.82 ms` vs. `32.98 ms`), whereas `all-MiniLM-L6-v2` preserves semantic intent when candidate resumes and job ads use differing clinical phrasing. Combining semantic similarity with deterministic eligibility gates gives the strongest real-world robustness.

---

## 2. Deterministic Eligibility Rule Engine

- **Test Suite:** 60 independently constructed positive, pending, negative (missing license / non-BSN diploma), and `unknown_awaiting_review` (Sharjah SHA) cases across UK-NMC, Germany, and UAE (`AE-DHA`, `AE-DOH`, `AE-MOHAP`, `AE-SHA`).
- **Observed Accuracy:** **60 / 60 (100.0%)**, 0 failures.

---

## 3. Graph-Based Career Pathway Optimization

- **Test Suite:** 25 feasible and infeasible budget/time scenarios across UK, Germany, and UAE.
- **Prerequisite Ordering Satisfaction:** **100.0%** (25 / 25 DAG topological validity).
- **Budget & Time Feasibility Detection:** **100.0%** (25 / 25), whereas a naive unconstrained baseline missed **10 / 10** infeasible budget/time scenarios.

---

## 4. Evidence-Grounded Career Assistant Retrieval

- **Test Suite:** 8 queries (6 official regulatory queries + 2 out-of-scope guarantee/salary traps).
- **Observed Score:** **7 / 8 (87.5%)** under strict `dha.gov.ae`-specific check on the UAE multi-authority comparison query (that query returned grounded UAE sources `mohap.gov.ae` and `doh.gov.ae` in top-4 rather than `dha.gov.ae`), and **2 / 2 (100%)** abstention accuracy on out-of-scope traps.
