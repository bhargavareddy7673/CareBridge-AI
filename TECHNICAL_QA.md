# Technical Q&A Preparation — CareBridge AI

**Q1: Why not use a single GPT/LLM prompt for matching and licensing advice?**  
**A:** Paid LLMs hallucinate regulatory fees, violate zero-cost/offline requirements, and risk leaking private resumes externally. CareBridge AI separates deterministic regulatory rules (100% verifiable), a NetworkX knowledge graph with source URLs, and local CPU `all-MiniLM-L6-v2` embeddings with strict abstention when evidence is absent.

**Q2: How do you prevent a high AI similarity score from recommending an ineligible nurse?**  
**A:** Our Hybrid Matching Engine computes semantic cosine similarity and statutory eligibility on two independent tracks. Sorting and tiering rank `ELIGIBLE` before `PARTIALLY_ELIGIBLE_PENDING`, and every recommendation explicitly displays missing mandatory credentials.

**Q3: Why did TF-IDF score slightly higher than `all-MiniLM-L6-v2` on your structured benchmark?**  
**A:** When synthetic queries and vacancies share exact canonical specialty tags (`"Critical Care & ICU Nursing"`), lexical TF-IDF achieves 1.00 exact overlap at lower latency (`13.8 ms` vs `33.0 ms`). On our paraphrase/vocabulary-mismatch stress split where exact tags are omitted, `all-MiniLM-L6-v2` outperforms TF-IDF (`0.35` vs `0.275` Precision@5). We transparently report both.

**Q4: How do you handle UAE's multi-authority nursing regulations?**  
**A:** CareBridge AI models four separate jurisdictions under Unified PQR v3: Dubai (`AE-DHA`), Abu Dhabi (`AE-DOH`), Northern Emirates (`AE-MOHAP`), and Sharjah (`AE-SHA`, explicitly marked `unknown_awaiting_review` for standalone fee tables).

**Q5: Does SHA-256 hashing verify a nurse's degree is authentic?**  
**A:** No — and we explicitly warn users and admins against that fallacy. SHA-256 proves only file integrity since upload. Official verification requires primary-source verification (e.g., DataFlow PSV / NMC) and recorded human audit references.
