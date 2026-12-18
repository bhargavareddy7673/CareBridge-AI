# CareBridge AI — AI & ML Evaluation Report

**Date:** 2026-12-17  
**Dataset Seed:** `42` (`186` open synthetic vacancies, `30` structured retrieval queries, `8` held-out paraphrase queries, `60` eligibility cases, `25` pathway optimization cases, `8` Career Assistant grounding queries)

---

## 1. Retrieval & Ranking Comparison

### Structured Queries (30 cases)
| Model | Precision@5 | Precision@10 | Recall@5 | Recall@10 | nDCG@10 | Mean Latency (ms) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **TF-IDF (`ngram_range=(1,2)`)** | `1.0000` | `1.0000` | `0.2235` | `0.4469` | `0.7934` | `13.42` |
| **MiniLM (`all-MiniLM-L6-v2`)** | `0.9800` | `0.9600` | `0.2199` | `0.4326` | `0.7822` | `30.42` |

### Paraphrase Stress Split (8 held-out queries)
| Model | Precision@5 |
| :--- | :---: |
| **TF-IDF Baseline** | `0.2750` (`27.5%`) |
| **MiniLM (`all-MiniLM-L6-v2`)** | `0.3500` (`35.0%`) |
| **Hybrid Normalized Ranker** | **`0.4500` (`45.0%`)** |

---

## 2. Deterministic & Grounding Benchmarks
- **Eligibility & Licensing Engine:** `60/60` (**100%**) across UK NMC, Germany Anerkennung, and UAE DHA/DOH/MOHAP rules.
- **Pathway Optimizer (Dijkstra + Pareto):** `25/25` (**100%**) prerequisite satisfaction and feasibility detection (vs. `10` misses in naive baseline).
- **Career Assistant Grounding:** `7/8` (**87.5%**) grounded with official regulatory citations and abstention on unsupported claims.

## 3. Limitations
- Paraphrase stress split currently contains 8 held-out queries; expanding to 50+ independently labelled clinical paraphrases is recommended as future work.
- Semantic similarity never overrides statutory licensing gates (`ELIGIBLE` vs `PARTIALLY_ELIGIBLE_PENDING` vs `INELIGIBLE`).
