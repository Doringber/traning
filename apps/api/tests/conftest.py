from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("COACH_DATA_DIR", str(tmp_path))
    monkeypatch.setenv("COACH_MODE", "demo")
    monkeypatch.setenv("COACH_DB_PATH", str(tmp_path / "coach.db"))

    from app.config import get_settings

    get_settings.cache_clear()
    settings = get_settings()
    settings.coach_mode = "demo"

    from app.db import init_db
    from app.main import app

    init_db()
    with TestClient(app) as c:
        yield c
    get_settings.cache_clear()
