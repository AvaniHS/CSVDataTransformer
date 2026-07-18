"""G0 validate / generate / export API tests."""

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


def _minimal_workspace() -> dict:
    return {
        "metadata": {
            "migrationId": "mig_export_test",
            "clientId": "client_demo",
            "version": "1.0.0",
        },
        "activeBlueprintId": "ui-bp-1",
        "blueprints": [
            {
                "id": "ui-bp-1",
                "blueprintId": "bp_export_test",
                "label": "Export BP",
                "sequenceOrder": 1,
                "target": {
                    "fileName": "employees_export.csv",
                    "columns": [
                        {"id": "c1", "name": "employee_id"},
                        {"id": "c2", "name": "full_name"},
                    ],
                },
                "sources": {
                    "rootSourceFileId": "src-1",
                    "rootAlias": "emp",
                    "includedSourceFileIds": ["src-1"],
                },
                "rootPreFilters": [],
                "joins": [],
                "derivations": [],
                "postFilters": [],
                "mappings": [
                    {
                        "id": "m1",
                        "targetColumn": "employee_id",
                        "sourceType": "DIRECT",
                        "sourceValue": "emp.id",
                        "castTo": "str",
                        "isNullable": False,
                        "defaultValue": "",
                    },
                    {
                        "id": "m2",
                        "targetColumn": "full_name",
                        "sourceType": "DIRECT",
                        "sourceValue": "emp.name",
                        "castTo": "str",
                        "isNullable": True,
                        "defaultValue": "",
                    },
                ],
            }
        ],
        "sourceFiles": [
            {
                "id": "src-1",
                "fileName": "employees.csv",
                "alias": "emp",
                "connectionRef": "local_file_system",
                "columns": [
                    {"name": "id", "inferredType": "string"},
                    {"name": "name", "inferredType": "string"},
                ],
                "sampleRows": [],
            }
        ],
        "targetFiles": [],
    }


def test_validate_sample_shape(client: TestClient) -> None:
    # Persist workspace then generate — assembler emits engine shape.
    created = client.post("/api/v1/session").json()
    session_id = created["sessionId"]
    client.put(
        f"/api/v1/session/{session_id}/workspace",
        json=_minimal_workspace(),
    )
    generated = client.post(
        "/api/v1/config/generate",
        json={"sessionId": session_id},
    )
    assert generated.status_code == 200, generated.text
    config = generated.json()["config"]
    assert "mappings" in config["blueprints"][0]
    keys = list(config["blueprints"][0].keys())
    assert keys.index("mappings") < keys.index("post_filters")

    validated = client.post("/api/v1/config/validate", json={"config": config})
    assert validated.status_code == 200
    assert validated.json()["valid"] is True


def test_validate_rejects_invalid_config(client: TestClient) -> None:
    response = client.post(
        "/api/v1/config/validate",
        json={"config": {"migration_id": "only"}},
    )
    assert response.status_code == 422
    body = response.json()
    assert body["error"] == "validation_failed"
    assert body["gate"] == "G0"
    assert body["details"]


def test_export_download(client: TestClient) -> None:
    created = client.post("/api/v1/session").json()
    session_id = created["sessionId"]
    client.put(
        f"/api/v1/session/{session_id}/workspace",
        json=_minimal_workspace(),
    )
    response = client.get(
        "/api/v1/config/export",
        params={"sessionId": session_id},
    )
    assert response.status_code == 200
    assert "attachment" in response.headers.get("content-disposition", "")
    assert b"mig_export_test" in response.content
