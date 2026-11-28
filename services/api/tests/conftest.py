import os
import tempfile
from pathlib import Path

# Use a throwaway SQLite file so tests need no Postgres.
_db = Path(tempfile.mkdtemp()) / "test.sqlite3"
os.environ["DATABASE_URL"] = f"sqlite:///{_db.as_posix()}"
os.environ["ANTHROPIC_API_KEY"] = ""

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.db import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import seed  # noqa: E402


@pytest.fixture(scope="session")
def client() -> TestClient:
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed(db)
    return TestClient(app)


def as_user(user_id: str) -> dict[str, str]:
    return {"X-Demo-User": user_id}
