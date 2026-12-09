# Deployment Guide — CareBridge AI

CareBridge AI is designed for **zero-cost local execution** on Apple Silicon / x86 laptops (SQLite + CPU `all-MiniLM-L6-v2`) and seamless transition to production cloud hosting.

## 1. Local Development Startup

### Backend (FastAPI + SQLite)
```bash
cd backend
source .venv/bin/activate
alembic upgrade head
python scripts/generate_synthetic_data.py --seed 42 --seed-db
python scripts/run_evaluation.py
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### Frontend (React + Vite)
```bash
cd frontend
npm run dev
```
Open `http://localhost:5173`. Vite automatically proxies `/api/*` requests to `http://127.0.0.1:8000`.

## 2. Docker Compose (PostgreSQL + Backend + Nginx Frontend)
1. Update `SECRET_KEY` and `POSTGRES_PASSWORD` in `docker-compose.yml` or an `.env` file.
2. Add `psycopg[binary]` to `backend/requirements.txt` if targeting PostgreSQL.
3. Run:
```bash
docker compose up --build
```

## 3. Cloud Hosting Compatibility
- **Frontend (Vercel):** Set root directory to `frontend`, build command `npm run build`, output directory `dist`, and configure `VITE_API_BASE_URL=https://<your-backend-host>/api/v1`.
- **Backend (Render / Railway / Cloud Run):** Deploy `backend/Dockerfile` on a CPU instance (minimum 1 GB RAM recommended for PyTorch + `all-MiniLM-L6-v2`), set `DATABASE_URL` to Supabase/PostgreSQL, and configure `CORS_ORIGINS` to your frontend domain.
- **Note:** No public deployment or paid cloud resource has been provisioned automatically.
