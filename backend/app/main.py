from contextlib import asynccontextmanager
import os

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

# Prevent expired user HF OAuth tokens from breaking public all-MiniLM-L6-v2 loads
os.environ.setdefault("HF_HUB_DISABLE_IMPLICIT_TOKEN", "1")

from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.services.matching_engine import get_embedding_model
from app.services.seed_reference import seed_reference_data
from app.api.v1 import admin, applications, auth, innovation, jobs, profiles, reference, trust

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_reference_data(db)
    finally:
        db.close()
    get_embedding_model()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="CareBridge AI — Ethical Global Healthcare Workforce Intelligence and Career Digital Twin Platform",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


@app.get("/health", tags=["System"])
def health_check():
    return {
        "status": "healthy",
        "service": settings.APP_NAME,
        "environment": settings.APP_ENV,
        "zero_cost_local_ai": not settings.ALLOW_EXTERNAL_LLM,
    }


@app.get(f"{settings.API_V1_PREFIX}/health", tags=["System"])
def api_health_check():
    return health_check()


app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
app.include_router(reference.router, prefix=settings.API_V1_PREFIX)
app.include_router(profiles.router, prefix=settings.API_V1_PREFIX)
app.include_router(jobs.router, prefix=settings.API_V1_PREFIX)
app.include_router(applications.router, prefix=settings.API_V1_PREFIX)
app.include_router(innovation.router, prefix=settings.API_V1_PREFIX)
app.include_router(trust.router, prefix=settings.API_V1_PREFIX)
app.include_router(admin.router, prefix=settings.API_V1_PREFIX)
