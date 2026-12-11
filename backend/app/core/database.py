from typing import Generator
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


def normalize_database_url(raw_url: str) -> str:
    """
    Normalize PostgreSQL URLs for SQLAlchemy + psycopg v3 (including Supabase Session Pooler / Neon)
    while keeping SQLite URLs unchanged.
    """
    url = (raw_url or "").strip()
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://") :]

    if url.startswith("postgresql+psycopg://"):
        parsed = urlparse(url)
        hostname = (parsed.hostname or "").lower()
        is_remote_managed = any(
            marker in hostname for marker in ("supabase.com", "supabase.co", "neon.tech", "render.com", "railway.app")
        )
        if is_remote_managed:
            q_pairs = dict(parse_qsl(parsed.query, keep_blank_values=True))
            q_pairs.setdefault("sslmode", "require")
            parsed = parsed._replace(query=urlencode(q_pairs))
            url = urlunparse(parsed)
    return url


settings = get_settings()
DATABASE_URL = normalize_database_url(settings.DATABASE_URL)

connect_args = {}
engine_kwargs = {"pool_pre_ping": True}
if DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False}
else:
    engine_kwargs.update({"pool_size": 5, "max_overflow": 5, "pool_recycle": 300})

engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    **engine_kwargs,
)

if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Declarative base for all CareBridge AI SQLAlchemy ORM models."""
    pass


def get_db() -> Generator[Session, None, None]:
    """Yield a transactional database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
