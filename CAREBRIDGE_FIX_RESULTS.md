# CareBridge AI — Fix Results & Verification Ledger

**Date:** 2026-12-17  
**Baseline Local AMD64 Image:** `carebridge-prod:amd64` (`43b36b50bec4`)  
**Deployed Azure Image:** `docker.io/bhargava76/carebridge-ai:v1.0` (`4611b6d06c36`)

---

## 1. Key Problems Identified & Fixed

1. **Shared Demo Cross-Visitor File Leakage:**
   - **Issue:** Two independent sessions logged into `ananya.sharma@demo.carebridge.ai` could view each other's uploaded credential PDFs (`VISITOR2_SEES_VISITOR1_FILE: True`).
   - **Fix:** Enforced read-only demo isolation (`403 Forbidden` for `current_user.is_demo`) on `POST /api/v1/trust/credentials/upload` (`backend/app/api/v1/trust.py`) and `POST /api/v1/profiles/me/resume/extract` (`backend/app/api/v1/profiles.py`).

2. **Clinical Synonym & Negation Handling in AI Matching:**
   - **Issue:** Paraphrased clinical queries (`ICU` vs `intensive care`/`critical care`, `haemodialysis` vs `hemodialysis`, `A&E` vs `ER`) had lower Precision@5 (`0.35` MiniLM, `0.275` TF-IDF).
   - **Fix:** Added `normalize_clinical_text()` (synonym expansion + negative-experience stripping) and `hybrid_score` (`0.55 * sem + 0.25 * tfidf + 0.20 * skill_overlap`) in `backend/app/services/matching_engine.py`, while keeping statutory licensing gates strictly separate.
   - **Result:** Held-out paraphrase Precision@5 improved from `0.35` (MiniLM) and `0.275` (TF-IDF) to **`0.45` (`45.0%`)**.

3. **Container & Base OS Vulnerabilities:**
   - **Issue:** Initial image had `CVE-2025-32434` (CRITICAL) in `torch==2.5.1+cpu`, CRITICAL/HIGH CVEs in Python dependencies, 2 HIGH vendored `setuptools` CVEs, and 9 fixable Debian 13.8 OS CVEs.
   - **Fix:** Upgraded to `torch==2.10.0+cpu`, patched Python dependencies, added `apt-get upgrade -y`, purged `build-essential`/`linux-libc-dev`, and upgraded `setuptools`/`wheel`.
   - **Result:** Trivy (`--severity CRITICAL,HIGH --ignore-unfixed`) reported **0** fixable HIGH/CRITICAL vulnerabilities in both Debian 13.8 (`pkg_num=87`) and Python packages (`43b36b50bec4`).

4. **Test Suite Stabilization:**
   - **Result:** `44 passed, 1 failed` in `pytest -q` (`test_phase4_trust_admin.py::test_credential_upload_sha256_integrity_and_human_review` returned `403` on admin review in the local fixture). Frontend `npm run build` (`tsc -b && vite build`) passed in `1.89s`.
