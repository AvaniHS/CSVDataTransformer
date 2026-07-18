"""Session API smoke tests."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.api.dependencies import get_session_store
from backend.app import create_app
from backend.storage.session_store import SessionStore


@pytest.fixture()
def client(tmp_path: Path):
    store = SessionStore(base_dir=tmp_path / "sessions")
    app = create_app()
    app.dependency_overrides[get_session_store] = lambda: store
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_create_put_get_workspace(client: TestClient) -> None:
    created = client.post("/api/v1/session")
    assert created.status_code == 200
    session_id = created.json()["sessionId"]

    workspace = {
        "metadata": {
            "migrationId": "mig_a",
            "clientId": "client_a",
            "version": "1.0.0",
        },
        "activeBlueprintId": "bp-1",
        "blueprints": [
            {
                "id": "bp-1",
                "blueprintId": "bp_bp1",
                "label": "Blueprint 1",
                "sequenceOrder": 1,
            }
        ],
        "sourceFiles": [],
        "targetFiles": [],
    }
    put = client.put(f"/api/v1/session/{session_id}/workspace", json=workspace)
    assert put.status_code == 200

    got = client.get(f"/api/v1/session/{session_id}")
    assert got.status_code == 200
    body = got.json()
    assert body["sessionId"] == session_id
    assert body["workspace"]["metadata"]["migrationId"] == "mig_a"
    assert body["workspace"]["blueprints"][0]["label"] == "Blueprint 1"


def test_get_missing_session_returns_404(client: TestClient) -> None:
    response = client.get("/api/v1/session/00000000-0000-0000-0000-000000000099")
    assert response.status_code == 404
    assert response.json()["error"] == "session_not_found"


def test_delete_session(client: TestClient) -> None:
    created = client.post("/api/v1/session")
    session_id = created.json()["sessionId"]
    deleted = client.delete(f"/api/v1/session/{session_id}")
    assert deleted.status_code == 204
    missing = client.get(f"/api/v1/session/{session_id}")
    assert missing.status_code == 404
