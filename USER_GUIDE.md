# User Guide & Installation Guide — CareBridge AI

## 1. Local Installation & Startup (macOS / Linux / Windows)

### Prerequisites
- Python 3.11+
- Node.js 20+ & npm
- ~2 GB disk space (for PyTorch CPU + `all-MiniLM-L6-v2` + `en_core_web_sm`)

### Step 1: Backend Setup
```bash
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m spacy download en_core_web_sm
alembic upgrade head
python scripts/generate_synthetic_data.py --seed 42 --seed-db
python scripts/run_evaluation.py
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### Step 2: Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## 2. Using CareBridge AI by Role

### Healthcare Professional
1. Click **Launch Interactive Demo / Sign In** and choose **Ananya Sharma (Candidate Demo)** or register your own account.
2. Open **Resume Intelligence** to download a synthetic PDF resume and run PyMuPDF + spaCy extraction, review extracted fields, and confirm saving.
3. Open **Global Job Explorer** to inspect semantic similarity (`all-MiniLM-L6-v2`) side-by-side with mandatory regulatory eligibility (`PARTIALLY_ELIGIBLE_PENDING` vs `ELIGIBLE`).
4. Launch **Career Digital Twin Studio** to toggle what-if upgrades (IELTS 7.0, NMC CBT/OSCE, German B2, UAE DataFlow, budget/time sliders) and inspect before-and-after impact charts without altering your verified profile.
5. Explore **Eligibility Graph** and **Pathway Optimizer** to compare Dijkstra lowest-cost/shortest-time and Pareto routes, including official source links and state-dependent unknowns.
6. Upload credentials in **Credential Vault** (SHA-256 verified) and query **Career Assistant** for cited official regulatory answers.

### Employer / Recruiter
1. Sign in as **Royal Nightingale NHS Trust** or **Al Zahra Horizon Medical Center (Dubai DHA)**.
2. Post vacancies in **Job Management** (automatically screened for fraud signals) and advance applicants through interview scheduling.
3. Use **Workforce Simulator** and **Ethical Recruitment** to evaluate candidate pools while honoring WHO 2023 Safeguards and zero-discrimination rules.

### Administrator
1. Sign in as **CareBridge Platform Admin**.
2. Audit uploaded credentials, verify pending organizations, inspect flagged listings, view security audit logs, and inspect live benchmark metrics in **AI Evaluation Lab**.
