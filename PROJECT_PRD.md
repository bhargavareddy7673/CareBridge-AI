# Product Requirements Document (PRD) — CareBridge AI

**Project Name:** CareBridge AI  
**Full Title:** CareBridge AI — Ethical Global Healthcare Workforce Intelligence and Career Digital Twin Platform  
**Tagline:** Connecting Talent. Transforming Careers. Strengthening Healthcare.  
**Competition:** FFE Engineering Innovation Challenge (Theme: Global Healthcare Talent Connect)  
**Document Version:** 1.0  
**Date:** 2026-12-08  

---

## 1. Executive Summary & Problem Statement

Global healthcare systems face acute workforce shortages alongside fragmented cross-border licensing pathways, opaque recruitment intermediaries, and ethical risks of depleting fragile health systems. Conventional job portals match keywords without understanding statutory eligibility, prerequisite dependencies, time/cost constraints, or international ethical safeguards.

**CareBridge AI** addresses this gap by combining:
1. **Career Digital Twin:** A stateful, interactive digital representation of a healthcare professional that supports deterministic what-if career simulations separated from verified profile data.
2. **Healthcare Eligibility Knowledge Graph:** A directed NetworkX regulatory dependency graph with source-backed rules (NMC UK, Anerkennung in Deutschland, UAE PQR across DHA/DoH/MOHAP/SHA) and explicit uncertainty tracking.
3. **Multi-Objective Career Pathway Optimization:** Graph search (Dijkstra and Pareto-frontier multi-objective search) across estimated cost, duration, and prerequisite constraints.
4. **Hybrid Explainable AI Job Matching:** Semantic matching (`all-MiniLM-L6-v2`) strictly separated from deterministic mandatory eligibility rules, benchmarked against TF-IDF.
5. **Trust & Ethical Safeguards:** WHO Health Workforce Support and Safeguards List (2023) policy intelligence, rule-based recruitment fraud risk screening, SHA-256 integrity-tracked credential review workflows, and source-grounded career assistance.

---

## 2. Target Domain & Scope

- **Initial Profession Focus:** Registered Nurses (RNs).
- **Initial Target Countries & Jurisdictions:**
  - **United Kingdom:** Nursing and Midwifery Council (NMC).
  - **Germany:** Federal/State *Berufsanerkennung* (*Regierungspräsidium* / state authorities via *Anerkennung in Deutschland*).
  - **United Arab Emirates:** Explicitly differentiated by jurisdiction:
    - Dubai Health Authority (**DHA**) — Emirate of Dubai
    - Department of Health (**DoH**) — Emirate of Abu Dhabi
    - Ministry of Health and Prevention (**MOHAP**) — Northern Emirates
    - Sharjah Health Authority (**SHA**) — Emirate of Sharjah (all aligned to Unified PQR v3)
- **Extensibility:** Data-driven country, jurisdiction, authority, profession, and requirement schemas allow adding new countries/professions without code rewrites.

---

## 3. User Roles & Capabilities

### 3.1 Healthcare Professional (Candidate)
- Registration, authentication, and profile management.
- PDF resume upload & NLP extraction (PyMuPDF + spaCy/rule-based structured extraction) with mandatory human-in-the-loop review before saving.
- Global job discovery with explainable Hybrid AI matching (semantic similarity vs. mandatory eligibility).
- Skill gap & qualification gap analysis.
- **Career Digital Twin Studio:** Interactive what-if simulations (experience, language, exam, registration, specialization, budget, target country), before-and-after comparison, save/compare/reset scenarios.
- **Eligibility Knowledge Graph Explorer:** Interactive graph visualization with provenance inspection.
- **Career Pathway Optimizer:** Shortest time, lowest cost, balanced, and budget-constrained Pareto pathways.
- Application Tracking System (apply, track status history, withdraw).
- Credential Vault (upload documents with SHA-256 hash, metadata, review status tracking).
- Evidence-Grounded Career Assistant (semantic retrieval with source citations).

### 3.2 Employer / Recruiter
- Registration, organization profile, and verification request submission.
- Vacancy creation & management (including automatic fraud-risk self-check indicators).
- Candidate search & explainable recommendation ranking.
- Recruitment pipeline management (Application statuses, shortlisting, interview scheduling/notes).
- Credential review access for applicants.
- **Ethical Recruitment Dashboard:** WHO Safeguards List compliance prompts and source-country policy guidance (non-discriminatory).
- **Workforce Simulator:** Scenario modeling over applicant/synthetic pools (eligible now vs. pending training).

### 3.3 Administrator
- User and role management.
- Organization verification & credential verification review queue (human audit workflow).
- Regulatory knowledge graph & requirement source management.
- Flagged recruitment listing review.
- Audit log viewer.
- System health & **AI Evaluation Dashboard** (TF-IDF vs. Sentence Transformer Precision@K, Recall@K, NDCG@K, latency, rule accuracy, pathway optimization checks).

---

## 4. Non-Functional Requirements

- **Zero-Cost Local Execution:** Runs on Apple Silicon macOS (8 GB RAM) with CPU inference and SQLite without requiring paid external AI APIs or GPUs.
- **Transparency & Integrity:** No fabricated scores, citations, or verification claims; explicit separation of synthetic demo data, estimated timelines/costs, and verified facts.
- **Security & Privacy:** Argon2/bcrypt password hashing, JWT RBAC, parameterized ORM queries, file validation, SHA-256 integrity hashing, audit logging, and data deletion workflows.
