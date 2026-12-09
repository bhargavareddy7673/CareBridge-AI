# Presentation Content — CareBridge AI (FFE Engineering Innovation Challenge)

## Slide 1: Title & Vision
- **CareBridge AI** — *Connecting Talent. Transforming Careers. Strengthening Healthcare.*
- Ethical Global Healthcare Workforce Intelligence & Career Digital Twin Platform.

## Slide 2: The Problem Beyond Job Portals
- Global nursing shortages collide with opaque cross-border licensing (NMC UK, German *Anerkennung*, UAE DHA/DoH/MOHAP/SHA), recruitment fee fraud, and ethical brain-drain risks in WHO Safeguards List nations.
- Generic job boards match keywords — they cannot simulate what-if credential paths, enforce statutory gates, or optimize cost/time budgets.

## Slide 3: Flagship Innovation — Career Digital Twin + Knowledge Graph
- **Career Digital Twin:** Stateful virtual twin isolated from verified profile data; simulates language, exam, budget, and country changes and recomputes eligibility, pathways, and job readiness in real time.
- **Regulatory Knowledge Graph (NetworkX):** Source-verified DAG with official URLs, review dates, OR-alternatives, and explicit uncertainty markers (e.g., German state variance, UAE SHA fee status).
- **Multi-Objective Pathway Optimizer:** Dijkstra shortest-cost/time search + Pareto frontier optimization with explicit infeasibility detection.

## Slide 4: Trust, Ethics & Responsible AI
- **WHO 2023 Safeguards Engine (55 countries):** Alerts employers against targeted active recruitment without discriminating against individual applicants.
- **Hybrid AI Gate:** `all-MiniLM-L6-v2` semantic similarity never overrides missing statutory licenses.
- **Fraud Screening & SHA-256 Vault:** Detects upfront-fee / guaranteed-visa fraud signals; separates file integrity hashing from primary-source verification.

## Slide 5: Empirical Results & Zero-Cost Architecture
- Runs locally on CPU (8 GB Apple Silicon MacBook, zero paid APIs, SQLite/PostgreSQL).
- **100% deterministic eligibility accuracy (60/60)**, **100% pathway feasibility accuracy (25/25)**, and transparent TF-IDF vs. `all-MiniLM-L6-v2` benchmarking across 500 synthetic profiles & 200 synthetic vacancies.
