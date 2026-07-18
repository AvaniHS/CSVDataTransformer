"""Import + round-trip tests (engine JSON ↔ workspace ↔ generate)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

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
ADVANCED_BLUEPRINT_ID = "bp_advanced_multi_source_transforms"
SPLIT_BLUEPRINT_IDS = {
    "bp_split_employees_active",
    "bp_split_employees_directory",
}


def _by_blueprint_id(
    blueprints: list[dict[str, Any]],
    *,
    id_key: str,
) -> dict[str, dict[str, Any]]:
    """Index blueprints and fail clearly when the sample contains duplicate ids."""
    indexed = {str(blueprint[id_key]): blueprint for blueprint in blueprints}
    assert len(indexed) == len(blueprints)
    return indexed


def _step_57_contract(blueprint: dict[str, Any]) -> dict[str, Any]:
    """
    Return the engine shape owned by steps 57–58 / 61.

    Includes dual post-filters (58), native CASE in pre_join_derivations /
    derivations (61), and mapping EXPRESSION fidelity (62).
    """
    joins = []
    for join in blueprint["sources"]["joins"]:
        joins.append(
            {
                key: join[key]
                for key in (
                    "join_type",
                    "connection_ref",
                    "file_name",
                    "alias",
                    "conditions",
                )
            }
            | {"pre_filters": join.get("pre_filters", [])}
        )
    return {
        "sequence_order": blueprint["sequence_order"],
        "blueprint_id": blueprint["blueprint_id"],
        "comment": blueprint["comment"],
        "target": blueprint["target"],
        "root_table": blueprint["sources"]["root_table"],
        "joins": joins,
        "pre_filters": blueprint["pre_filters"],
        "pre_join_derivations": blueprint.get("pre_join_derivations", []),
        "derivations": blueprint["derivations"],
        "post_filters": blueprint["post_filters"],
        "mappings": blueprint["mappings"],
    }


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

    assert {
        key: rebuilt[key] for key in ("migration_id", "client_id", "version")
    } == {
        key: sample_config[key] for key in ("migration_id", "client_id", "version")
    }

    original_by_id = _by_blueprint_id(
        sample_config["blueprints"],
        id_key="blueprint_id",
    )
    rebuilt_by_id = _by_blueprint_id(rebuilt["blueprints"], id_key="blueprint_id")
    assert rebuilt_by_id.keys() == original_by_id.keys()

    for blueprint_id, original in original_by_id.items():
        rebuilt_bp = rebuilt_by_id[blueprint_id]
        assert _step_57_contract(rebuilt_bp) == _step_57_contract(original)
        # Step 59: downloaded filter trees never invent physical alias__column.
        assert "__" not in json.dumps(rebuilt_bp.get("pre_filters") or [])
        assert "__" not in json.dumps(rebuilt_bp.get("post_filters") or [])
        for join in rebuilt_bp["sources"]["joins"]:
            assert "__" not in json.dumps(join.get("conditions") or [])
            assert "__" not in json.dumps(join.get("pre_filters") or [])


def test_expanded_sample_hydrates_kitchen_sink_and_source_split(
    sample_config: dict,
) -> None:
    workspace = hydrate_workspace_from_config(sample_config)
    blueprints = _by_blueprint_id(workspace["blueprints"], id_key="blueprintId")

    assert list(blueprints) == [
        blueprint["blueprint_id"] for blueprint in sample_config["blueprints"]
    ]
    assert [bp["sequenceOrder"] for bp in blueprints.values()] == [1, 2, 3, 4, 5]

    advanced = blueprints[ADVANCED_BLUEPRINT_ID]
    assert [join["alias"] for join in advanced["joins"]] == ["dept", "loc"]
    assert advanced["joins"][0]["conditions"][1]["kind"] == "group"
    assert advanced["joins"][0]["conditions"][1]["logic"] == "OR"
    assert advanced["rootPreFilters"][0]["conditions"][1]["kind"] == "group"
    assert advanced["rootPreFilters"][1]["kind"] == "expression"
    assert advanced["preJoinKeys"][0]["outputName"] == "effective_department_id"
    assert advanced["preJoinKeys"][0]["nativeCase"] is not None
    assert advanced["preJoinKeys"][0]["advancedExpression"] == ""
    assert [item["variableName"] for item in advanced["derivations"]] == [
        "dept_id_plus_zero",
        "email_local",
        "dept_kind",
    ]
    assert advanced["derivations"][2]["nativeCase"] is not None
    assert len(advanced["derivations"][2]["nativeCase"]["branches"]) == 2
    assert [node["kind"] for node in advanced["postFilters"]] == [
        "group",
        "expression",
    ]
    assert advanced["mappings"][-1]["sourceType"] == "CONSTANT"
    assert advanced["mappings"][-1]["sourceValue"] == "CSV_TRANSFORMER"

    split = [blueprints[blueprint_id] for blueprint_id in SPLIT_BLUEPRINT_IDS]
    assert len({bp["sources"]["rootSourceFileId"] for bp in split}) == 1
    assert {bp["target"]["fileName"] for bp in split} == {
        "employees_active.csv",
        "employees_directory.csv",
    }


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
    original_by_id = _by_blueprint_id(
        sample_config["blueprints"],
        id_key="blueprint_id",
    )
    generated_by_id = _by_blueprint_id(config["blueprints"], id_key="blueprint_id")
    assert generated_by_id.keys() == original_by_id.keys()
    assert _step_57_contract(generated_by_id[ADVANCED_BLUEPRINT_ID]) == (
        _step_57_contract(original_by_id[ADVANCED_BLUEPRINT_ID])
    )


def test_import_rejects_invalid_config(client: TestClient) -> None:
    session_id = client.post("/api/v1/session").json()["sessionId"]
    response = client.post(
        "/api/v1/config/import",
        json={"sessionId": session_id, "config": {"migration_id": "x"}},
    )
    assert response.status_code == 422
    assert response.json()["gate"] == "G0"
