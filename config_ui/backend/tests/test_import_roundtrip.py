"""Import + round-trip tests (engine JSON ↔ workspace ↔ generate)."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.api.dependencies import get_session_store
from backend.app import create_app
from backend.domain.assembler import assemble_engine_config
from backend.domain.hydrator import hydrate_workspace_from_config
from backend.storage.session_store import SessionStore
from backend.validation.g0 import validate_g0

REPO_ROOT = Path(__file__).resolve().parents[3]
SAMPLE_CONFIG = REPO_ROOT / "sampleConfig.json"


@pytest.fixture()
def client(tmp_path: Path):
    store = SessionStore(base_dir=tmp_path / "sessions")
    app = create_app()
    app.dependency_overrides[get_session_store] = lambda: store
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def sample_config() -> dict:
    return json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))


def test_hydrate_assemble_round_trip_preserves_core(sample_config: dict) -> None:
    validate_g0(sample_config)
    workspace = hydrate_workspace_from_config(sample_config)
    rebuilt = assemble_engine_config(workspace)
    validate_g0(rebuilt)

    assert rebuilt["migration_id"] == sample_config["migration_id"]
    assert rebuilt["client_id"] == sample_config["client_id"]
    assert len(rebuilt["blueprints"]) == len(sample_config["blueprints"])

    for original, generated in zip(
        sorted(sample_config["blueprints"], key=lambda b: b["sequence_order"]),
        rebuilt["blueprints"],
        strict=True,
    ):
        assert generated["blueprint_id"] == original["blueprint_id"]
        assert generated["target"]["file_name"] == original["target"]["file_name"]
        assert generated["sources"]["root_table"]["file_name"] == original[
            "sources"
        ]["root_table"]["file_name"]
        assert generated["sources"]["root_table"]["alias"] == original["sources"][
            "root_table"
        ]["alias"]
        assert len(generated["sources"]["joins"]) == len(
            original["sources"]["joins"]
        )
        assert [
            (m["target_column"], m["source_type"], m["source_value"])
            for m in generated["mappings"]
        ] == [
            (m["target_column"], m["source_type"], m["source_value"])
            for m in original["mappings"]
        ]


def test_import_api_then_generate(client: TestClient, sample_config: dict) -> None:
    session_id = client.post("/api/v1/session").json()["sessionId"]
    imported = client.post(
        "/api/v1/config/import",
        json={"sessionId": session_id, "config": sample_config},
    )
    assert imported.status_code == 200, imported.text
    body = imported.json()
    assert body["workspace"]["metadata"]["migrationId"] == sample_config[
        "migration_id"
    ]
    assert len(body["workspace"]["blueprints"]) == len(sample_config["blueprints"])
    assert len(body["workspace"]["sourceFiles"]) == 3

    generated = client.post(
        "/api/v1/config/generate",
        json={"sessionId": session_id},
    )
    assert generated.status_code == 200, generated.text
    config = generated.json()["config"]
    assert config["migration_id"] == sample_config["migration_id"]
    assert config["blueprints"][0]["blueprint_id"] == sample_config["blueprints"][
        0
    ]["blueprint_id"]


def test_import_rejects_invalid_config(client: TestClient) -> None:
    session_id = client.post("/api/v1/session").json()["sessionId"]
    response = client.post(
        "/api/v1/config/import",
        json={"sessionId": session_id, "config": {"migration_id": "x"}},
    )
    assert response.status_code == 422
    assert response.json()["gate"] == "G0"
