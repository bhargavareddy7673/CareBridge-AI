from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment or defaults."""

    APP_NAME: str = "CareBridge AI"
    APP_ENV: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"

    SECRET_KEY: str = "carebridge-local-dev-secret-key-change-in-production-64chars"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 120
    ALGORITHM: str = "HS256"

    ADMIN_EMAIL: str = "admin@carebridge.ai"
    ADMIN_INITIAL_PASSWORD: str = "DemoAdmin2026!"
    ENABLE_PUBLIC_DEMO_ACCOUNTS: bool = True
    STORAGE_BACKEND: str = "auto"
    SUPABASE_URL: str = ""
    SUPABASE_SECRET_KEY: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_STORAGE_BUCKET: str = "carebridge-credentials"
    ENABLE_PUBLIC_LIVE_FEED_REDISTRIBUTION: bool = False

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173"

    DATABASE_URL: str = "sqlite:///./carebridge.db"

    UPLOAD_DIR: str = "./storage/uploads"
    MAX_UPLOAD_SIZE_MB: int = 10

    EMBEDDING_MODEL_NAME: str = "sentence-transformers/all-MiniLM-L6-v2"
    SPACY_MODEL_NAME: str = "en_core_web_sm"
    ENABLE_FAISS: bool = False

    EXTERNAL_LLM_API_KEY: str = ""
    EXTERNAL_LLM_MODEL: str = ""
    ALLOW_EXTERNAL_LLM: bool = False

    # Live Healthcare Vacancy Providers & Synchronization (Zero-Cost Safe Defaults)
    LIVE_SYNC_ENABLED: bool = True
    LIVE_SYNC_INTERVAL_HOURS: int = 6
    LIVE_HTTP_TIMEOUT_SECONDS: float = 12.0

    # Authorised Permanent Free Public Feed: NHS Jobs Self-Serve XML
    NHS_JOBS_ENABLED: bool = True
    NHS_JOBS_BASE_URL: str = "https://www.jobs.nhs.uk/api/v1/search_xml"
    NHS_JOBS_MAX_PAGES: int = 4

    # Optional Credential-Gated APIs (Disabled Unless Configured)
    ADZUNA_APP_ID: str = ""
    ADZUNA_APP_KEY: str = ""
    ADZUNA_DAILY_QUOTA: int = 250

    JOOBLE_API_KEY_UK: str = ""
    JOOBLE_API_KEY_DE: str = ""
    JOOBLE_API_KEY_AE: str = ""
    JOOBLE_DAILY_QUOTA: int = 100

    # Bundesagentur fuer Arbeit (requires explicit institutional API key/permission)
    BA_JOBSUCHE_ENABLED: bool = False
    BA_JOBSUCHE_API_KEY: str = ""

    # Official World Bank / WHO NHWA Open Statistics API (zero key needed)
    WORLDBANK_SYNC_ENABLED: bool = True

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def effective_supabase_key(self) -> str:
        return (self.SUPABASE_SECRET_KEY or self.SUPABASE_SERVICE_ROLE_KEY).strip()

    @property
    def is_production(self) -> bool:
        return self.APP_ENV.strip().lower() in {"production", "prod"}

    def validate_production_safety(self) -> None:
        """Fail closed when deploying in production with insecure secrets or default credentials."""
        if not self.is_production:
            return
        insecure_secrets = {
            "",
            "carebridge-local-dev-secret-key-change-in-production-64chars",
            "replace-with-a-random-64-char-secret-in-production",
            "replace-with-64-char-random-secret-before-deploying",
            "changeme",
        }
        if self.SECRET_KEY.strip() in insecure_secrets or len(self.SECRET_KEY.strip()) < 32:
            raise ValueError(
                "Production startup blocked: configure a unique SECRET_KEY of at least 32 characters."
            )
        if (
            self.ADMIN_INITIAL_PASSWORD.strip() == "DemoAdmin2026!"
            or len(self.ADMIN_INITIAL_PASSWORD.strip()) < 12
        ):
            raise ValueError(
                "Production startup blocked: rotate ADMIN_INITIAL_PASSWORD (minimum 12 characters; default demo password disallowed)."
            )
        if "*" in self.cors_origin_list:
            raise ValueError(
                "Production startup blocked: wildcard '*' is disallowed in CORS_ORIGINS."
            )

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def upload_path(self) -> Path:
        p = Path(self.UPLOAD_DIR)
        p.mkdir(parents=True, exist_ok=True)
        return p


@lru_cache
def get_settings() -> Settings:
    return Settings()
