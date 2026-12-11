import asyncio
from contextlib import asynccontextmanager
import os

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

# Prevent expired user HF OAuth tokens from breaking public all-MiniLM-L6-v2 loads
os.environ.setdefault("HF_HUB_DISABLE_IMPLICIT_TOKEN", "1")

from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.services.live_providers import ensure_provider_states, refresh_live_providers, sync_worldbank_workforce_stats
from app.services.matching_engine import get_embedding_model
from app.services.seed_reference import seed_reference_data
from app.api.v1 import admin, applications, auth, innovation, jobs, live_jobs, profiles, reference, trust

settings = get_settings()


async def _periodic_live_sync_loop():
    """Run non-blocking periodic refreshes respecting the configured interval without halting app boot."""
    await asyncio.sleep(2.0)
    interval_secs = max(1, settings.LIVE_SYNC_INTERVAL_HOURS) * 3600
    while True:
        try:
            def _run_once():
                db = SessionLocal()
                try:
                    refresh_live_providers(db, force=False)
                    sync_worldbank_workforce_stats(db, force=False)
                finally:
                    db.close()

            await asyncio.to_thread(_run_once)
        except asyncio.CancelledError:
            raise
        except Exception:
            # Never crash the background scheduler if external networks are temporarily offline
            pass
        await asyncio.sleep(interval_secs)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.validate_production_safety()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_reference_data(db)
        ensure_provider_states(db)
    finally:
        db.close()
    get_embedding_model()

    sync_task = None
    if settings.LIVE_SYNC_ENABLED and not os.environ.get("PYTEST_CURRENT_TEST"):
        sync_task = asyncio.create_task(_periodic_live_sync_loop())

    try:
        yield
    finally:
        if sync_task:
            sync_task.cancel()
            try:
                await sync_task
            except asyncio.CancelledError:
                pass


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="CareBridge AI — Ethical Global Healthcare Workforce Intelligence and Career Digital Twin Platform",
    docs_url=None if (settings.is_production and not settings.DEBUG) else "/docs",
    redoc_url=None if (settings.is_production and not settings.DEBUG) else "/redoc",
    openapi_url=None if (settings.is_production and not settings.DEBUG) else "/openapi.json",
    lifespan=lifespan,
)


@app.exception_handler(Exception)
async def safe_unhandled_exception_handler(_request: Request, _exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal error occurred while processing your request."},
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
app.include_router(live_jobs.router, prefix=settings.API_V1_PREFIX)
app.include_router(applications.router, prefix=settings.API_V1_PREFIX)
app.include_router(innovation.router, prefix=settings.API_V1_PREFIX)
app.include_router(trust.router, prefix=settings.API_V1_PREFIX)
app.include_router(admin.router, prefix=settings.API_V1_PREFIX)

# Optional single-container SPA serving (for Hugging Face Docker Spaces)
_STATIC_DIR = os.environ.get("CAREBRIDGE_STATIC_DIR", "/app/static")
if os.path.isdir(_STATIC_DIR):
    _ASSETS_DIR = os.path.join(_STATIC_DIR, "assets")
    if os.path.isdir(_ASSETS_DIR):
        app.mount("/assets", StaticFiles(directory=_ASSETS_DIR), name="static-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path == "health":
            raise HTTPException(status_code=404, detail="Not found")
        candidate = os.path.join(_STATIC_DIR, full_path)
        if full_path and os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(os.path.join(_STATIC_DIR, "index.html"))
