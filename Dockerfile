# Multi-stage single-container build for Hugging Face Docker Spaces (Port 7860, ₹0 CPU Basic)
FROM node:22-alpine AS frontend-build
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HF_HUB_DISABLE_IMPLICIT_TOKEN=1 \
    HF_HOME=/app/models_cache \
    CAREBRIDGE_STATIC_DIR=/app/static \
    PORT=7860

WORKDIR /app

COPY backend/requirements.txt ./requirements.txt
RUN --mount=type=cache,target=/root/.cache/pip \
    apt-get update && \
    apt-get upgrade -y --no-install-recommends && \
    apt-get install -y --no-install-recommends build-essential && \
    pip install --default-timeout=300 --index-url https://download.pytorch.org/whl/cpu torch==2.10.0 && \
    pip install --default-timeout=300 -r requirements.txt && \
    pip install --default-timeout=300 --upgrade setuptools wheel && \
    pip check && \
    apt-get purge -y --auto-remove build-essential && \
    rm -rf /var/lib/apt/lists/*

RUN python -m spacy download en_core_web_sm && \
    mkdir -p /app/models_cache && \
    python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('sentence-transformers/all-MiniLM-L6-v2', device='cpu', token=False)"

COPY backend/ ./
COPY --from=frontend-build /frontend/dist /app/static

RUN mkdir -p /app/storage/uploads /app/data/generated && \
    adduser --disabled-password --gecos "" appuser && \
    chown -R appuser:appuser /app

USER appuser

EXPOSE 7860

CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
