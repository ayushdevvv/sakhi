"""Isolated SQLite configuration for the backend test suite."""
import os
import tempfile
from pathlib import Path

TEST_DB = Path(tempfile.gettempdir()) / f"sakhisarthi_pytest_{os.getpid()}.db"
os.environ["ENVIRONMENT"] = "development"
os.environ["SECRET_KEY"] = "test-only-sakhisarthi-secret-key-that-is-long-enough-2026"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"
os.environ["SEED_DEMO"] = "true"
os.environ["DEMO_MODE"] = "true"
os.environ["CORS_ORIGINS"] = "http://testserver"
