import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

# Ensure offline-safe HF loading during tests
os.environ.setdefault("HF_HUB_DISABLE_IMPLICIT_TOKEN", "1")

from app.core.database import Base, get_db
from app.core.rate_limit import auth_rate_limiter, upload_rate_limiter
from app.main import app
from app.services.seed_reference import seed_reference_data


@pytest.fixture(scope="session")
def test_db_path(tmp_path_factory):
    db_dir = tmp_path_factory.mktemp("carebridge_db")
    return db_dir / "test_carebridge.db"


@pytest.fixture(scope="session")
def engine(test_db_path):
    url = f"sqlite:///{test_db_path}"
    eng = create_engine(url, connect_args={"check_same_thread": False})

    @event.listens_for(eng, "connect")
    def _pragma(dbapi_connection, _):
        c = dbapi_connection.cursor()
        c.execute("PRAGMA foreign_keys=ON")
        c.close()

    Base.metadata.create_all(bind=eng)
    return eng


@pytest.fixture(scope="session")
def SessionTesting(engine):
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = TestingSession()
    try:
        seed_reference_data(db)
    finally:
        db.close()
    return TestingSession


@pytest.fixture()
def db_session(SessionTesting):
    db = SessionTesting()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture()
def client(SessionTesting):
    auth_rate_limiter.reset()
    upload_rate_limiter.reset()

    def override_get_db():
        db = SessionTesting()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
