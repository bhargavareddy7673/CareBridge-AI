# Test Plan — CareBridge AI

## 1. Testing Strategy
CareBridge AI employs a three-tier automated testing pyramid executed against actual running code:
1. **Backend Unit & Integration Tests (`pytest` + `httpx`/`TestClient`):** Verify core logic, database integrity, RBAC, AI/ML engines, and API contracts.
2. **Frontend Unit/Component Tests (`vitest` + `@testing-library/react`):** Verify UI components, state transitions, and API formatting.
3. **End-to-End Browser Tests (`playwright`):** Verify real full-stack user journeys across desktop (`1440x900`) and mobile (`390x844`) viewports.

## 2. Coverage Matrix

| Module | Test Scope |
| :--- | :--- |
| **Auth & RBAC** | Registration, login, invalid credentials, token expiry, candidate vs. employer vs. admin role boundaries, IDOR prevention on applications & credentials. |
| **Database & Migrations** | Schema creation, foreign keys, unique constraints, cascade/deletion behavior. |
| **Resume Intelligence** | Valid synthetic PDF extraction, encrypted/corrupt/empty/non-PDF error handling, human-review unverified flag preservation. |
| **Hybrid AI Matching** | Sentence Transformer embedding similarity, TF-IDF baseline execution, deterministic eligibility gating (high semantic score does NOT override missing license). |
| **Digital Twin** | Baseline preservation, what-if mutation recalculation, before-and-after diffs, save/compare/reset scenarios. |
| **Knowledge Graph** | Graph construction, prerequisite traversal, provenance metadata completeness, unknown/state-dependent flag preservation. |
| **Pathway Optimizer** | Dijkstra min-cost/min-time paths, Pareto multi-objective filtering, prerequisite ordering, budget/time infeasibility handling. |
| **Ethics & Fraud** | WHO 2023 Safeguards List flagging, non-discrimination check (candidate not auto-rejected), fraud signal scoring & disclaimer distinction. |
| **Credentials & ATS** | SHA-256 hash generation & tampering detection, human review state machine, ATS status transitions & history timestamps. |
| **Career Assistant** | Grounded retrieval citations, out-of-scope abstention behavior. |
| **Playwright E2E** | Full curated 8-step demo journey (Resume -> Match -> Eligibility Gap -> Digital Twin -> Pathway Optimizer -> Employer Review -> Ethical Warning -> ATS) + Desktop & Mobile layout checks. |
