"""The schema file the frontend's client is generated from."""

import json
from pathlib import Path

from fastapi.testclient import TestClient

from backend.export_openapi import export_openapi


def test_writes_the_schema_the_app_serves(tmp_path: Path, client: TestClient) -> None:
    path = tmp_path / "openapi.json"
    export_openapi(path)
    assert json.loads(path.read_text(encoding="utf-8")) == client.get("/openapi.json").json()
