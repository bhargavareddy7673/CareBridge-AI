# CareBridge AI — 10-Slide Major Project Presentation

1. **Title & Problem:** CareBridge AI — Ethical, Explainable Cross-Border Healthcare Career Intelligence (UK, Germany, UAE).
2. **Motivation:** Global nursing shortages vs. fragmented statutory licensing (NMC, Anerkennung, DHA/DOH/MOHAP) and opaque black-box job portals.
3. **System Architecture:** React SPA + FastAPI + Supabase PostgreSQL/Storage + CPU-only AI deployed on Azure Container Apps (`eastasia`, `0-1` replicas, `$0` idle).
4. **Resume Intelligence:** PyMuPDF + spaCy (`en_core_web_sm`) with mandatory human-in-the-loop review and Android Chrome `Blob` materialization.
5. **Hybrid AI Matching:** `0.55 * MiniLM + 0.25 * TF-IDF + 0.20 * SkillOverlap` with clinical synonym/negation normalization (`normalize_clinical_text`).
6. **Deterministic Licensing Engine:** Statutory gates (`60/60` = 100%) strictly separated from semantic similarity; never guarantees visas or licenses.
7. **Career Digital Twin & Pathway Optimizer:** NetworkX Dijkstra + Pareto frontier (`25/25` = 100% prerequisite & feasibility accuracy).
8. **Security & Privacy:** Read-only demo isolation (`403`), `bcrypt`, JWT `token_version`, private Supabase PDFs (`401`/`403`), Trivy 0 fixable HIGH/CRITICAL CVEs.
9. **Experimental Results:** Structured (`1.00` TF-IDF / `0.98` MiniLM) & Paraphrase (`0.45` Hybrid vs `0.35` MiniLM / `0.275` TF-IDF); 90 live Jooble roles.
10. **Conclusion & Future Scope:** Expand paraphrase benchmark to 50+ queries; add multi-language clinical NER.
