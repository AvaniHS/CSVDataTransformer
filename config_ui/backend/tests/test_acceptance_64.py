"""Step 64 — lossless ``samples/manual_advanced`` round-trip acceptance."""

from __future__ import annotations

import json
import shutil
from copy import deepcopy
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
from csv_data_transformer.pipeline.orchestrator import Orchestrator
from csv_data_transformer.pipeline.validator import (
    validate_config_schema,
    validate_config_schema_dict,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
MANUAL_DIR = REPO_ROOT / "samples" / "manual_advanced"
MANUAL_CONFIG = MANUAL_DIR / "config.json"
MANUAL_INPUT = MANUAL_DIR / "input"
EXPECTED_CSV = MANUAL_DIR / "expected" / "sales_enriched_export.csv"
BLUEPRINT_ID = "bp_advanced_joins_and_transforms"


def _normalize_filter_tree(nodes: list[Any]) -> list[Any]:
    """Drop UI-only ids; keep engine-visible filter semantics."""
    return [_normalize_filter_node(node) for node in nodes if isinstance(node, dict)]


def _normalize_filter_node(node: dict[str, Any]) -> dict[str, Any]:
    if node.get("type") == "expression" or (
        "value" in node and "type" in node and "logic" not in node and "left" not in node
    ):
        return {"type": "expression", "value": node.get("value") or ""}

    if "logic" in node and "conditions" in node:
        return {
            "logic": node.get("logic") or "AND",
            "conditions": _normalize_filter_tree(list(node.get("conditions") or [])),
        }

    row: dict[str, Any] = {
        "left": node.get("left") or "",
        "operator": node.get("operator") or "==",
    }
    if "right" in node or "right_type" in node:
        if node.get("operator") not in {"IS_NULL", "IS_NOT_NULL"}:
            row["right"] = node.get("right")
            row["right_type"] = node.get("right_type") or "literal"
    return row


def _normalize_derivation(item: dict[str, Any]) -> dict[str, Any]:
    transform = item.get("transform_type")
    base: dict[str, Any] = {
        "variable_name": item.get("variable_name"),
        "transform_type": transform,
        "comment": item.get("comment"),
    }
    if transform == "CASE":
        base["branches"] = [
            {
                "when": _normalize_filter_node(branch["when"]),
                "then": branch.get("then"),
            }
            for branch in (item.get("branches") or [])
            if isinstance(branch, dict) and isinstance(branch.get("when"), dict)
        ]
        base["else"] = item.get("else")
        return base
    if transform == "REGEXP_REPLACE":
        base["source"] = item.get("source")
        base["pattern"] = item.get("pattern")
        base["replacement"] = item.get("replacement")
        return base
    base["expression"] = item.get("expression")
    return base


def _normalize_mapping(item: dict[str, Any]) -> dict[str, Any]:
    return {
        "target_column": item.get("target_column"),
        "source_type": item.get("source_type"),
        "source_value": item.get("source_value"),
        "cast_to": item.get("cast_to"),
        "is_nullable": item.get("is_nullable"),
        "default_value": item.get("default_value"),
    }


def _normalize_join(join: dict[str, Any]) -> dict[str, Any]:
    row: dict[str, Any] = {
        "join_type": join.get("join_type"),
        "connection_ref": join.get("connection_ref"),
        "file_name": join.get("file_name"),
        "alias": join.get("alias"),
        "conditions": _normalize_filter_tree(list(join.get("conditions") or [])),
    }
    pre_filters = list(join.get("pre_filters") or [])
    if pre_filters:
        row["pre_filters"] = _normalize_filter_tree(pre_filters)
    return row


def normalize_manual_advanced_blueprint(blueprint: dict[str, Any]) -> dict[str, Any]:
    """
    UI-supported semantic shape for step 64.

    Ignores decorative comments on root/join/target, connection paths,
    ``$schema`` relativity, JSON key order, and empty join ``pre_filters``.
    """
    sources = blueprint.get("sources") or {}
    root = sources.get("root_table") or {}
    return {
        "sequence_order": blueprint.get("sequence_order"),
        "blueprint_id": blueprint.get("blueprint_id"),
        "comment": blueprint.get("comment"),
        "root_table": {
            "connection_ref": root.get("connection_ref"),
            "file_name": root.get("file_name"),
            "alias": root.get("alias"),
        },
        "joins": [_normalize_join(join) for join in (sources.get("joins") or [])],
        "pre_filters": _normalize_filter_tree(list(blueprint.get("pre_filters") or [])),
        "pre_join_derivations": [
            _normalize_derivation(item)
            for item in (blueprint.get("pre_join_derivations") or [])
        ],
        "derivations": [
            _normalize_derivation(item) for item in (blueprint.get("derivations") or [])
        ],
        "mappings": [
            _normalize_mapping(item) for item in (blueprint.get("mappings") or [])
        ],
        "post_filters": _normalize_filter_tree(
            list(blueprint.get("post_filters") or [])
        ),
        "target": {
            "connection_ref": (blueprint.get("target") or {}).get("connection_ref"),
            "file_name": (blueprint.get("target") or {}).get("file_name"),
        },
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
def manual_sample() -> dict[str, Any]:
    return json.loads(MANUAL_CONFIG.read_text(encoding="utf-8"))


def test_manual_advanced_hydrate_export_preserves_semantics(
    manual_sample: dict[str, Any],
) -> None:
    validate_g0(manual_sample)
    workspace = hydrate_workspace_from_config(manual_sample)
    rebuilt = assemble_engine_config(workspace)
    validate_g0(rebuilt)

    assert rebuilt["migration_id"] == manual_sample["migration_id"]
    assert rebuilt["client_id"] == manual_sample["client_id"]
    assert rebuilt["version"] == manual_sample["version"]
    assert len(rebuilt["blueprints"]) == 1

    original = manual_sample["blueprints"][0]
    generated = rebuilt["blueprints"][0]
    assert normalize_manual_advanced_blueprint(generated) == (
        normalize_manual_advanced_blueprint(original)
    )

    # Spot-check UI hydrate shapes for fidelity areas owned by 58/61/62.
    bp = workspace["blueprints"][0]
    assert bp["blueprintId"] == BLUEPRINT_ID
    assert [join["alias"] for join in bp["joins"]] == ["prod", "reg"]
    assert bp["joins"][1]["conditions"][1]["kind"] == "group"
    assert bp["joins"][1]["conditions"][1]["logic"] == "OR"
    assert [node["kind"] for node in bp["postFilters"]] == ["group", "expression"]
    assert bp["preJoinKeys"][0]["nativeCase"] is not None
    assert bp["preJoinKeys"][0]["advancedExpression"] == ""
    status_tier = next(
        item for item in bp["derivations"] if item["variableName"] == "status_tier"
    )
    assert status_tier["nativeCase"] is not None
    mappings = {row["targetColumn"]: row for row in bp["mappings"]}
    assert mappings["data_source"]["sourceType"] == "CONSTANT"
    assert mappings["future_expansion_field"]["sourceType"] == "EXPRESSION"
    assert mappings["phone_digits"]["defaultValue"] == "0000000000"
    assert mappings["contact_email"]["isNullable"] is False


def test_manual_advanced_import_api_generate_round_trip(
    client: TestClient,
    manual_sample: dict[str, Any],
) -> None:
    session_id = client.post("/api/v1/session").json()["sessionId"]
    imported = client.post(
        "/api/v1/config/import",
        json={"sessionId": session_id, "config": manual_sample},
    )
    assert imported.status_code == 200, imported.text
    workspace = imported.json()["workspace"]
    assert len(workspace["blueprints"]) == 1
    assert workspace["blueprints"][0]["blueprintId"] == BLUEPRINT_ID

    generated = client.post(
        "/api/v1/config/generate",
        json={"sessionId": session_id},
    )
    assert generated.status_code == 200, generated.text
    rebuilt = generated.json()["config"]
    validate_g0(rebuilt)
    assert normalize_manual_advanced_blueprint(rebuilt["blueprints"][0]) == (
        normalize_manual_advanced_blueprint(manual_sample["blueprints"][0])
    )


def test_manual_advanced_parent_run_matches_expected(tmp_path: Path) -> None:
    sample = json.loads(MANUAL_CONFIG.read_text(encoding="utf-8"))
    workspace = hydrate_workspace_from_config(sample)
    rebuilt = assemble_engine_config(workspace)

    input_dir = tmp_path / "input"
    output_dir = tmp_path / "output"
    input_dir.mkdir()
    output_dir.mkdir()
    for name in ("sales_orders.csv", "products.csv", "regions.csv"):
        shutil.copy(MANUAL_INPUT / name, input_dir / name)

    runnable = deepcopy(rebuilt)
    runnable["connections"]["local_file_system"]["base_path"] = str(input_dir)
    runnable["connections"]["local_file_system"]["target_path"] = str(output_dir)

    validate_config_schema_dict(runnable)
    pipeline = validate_config_schema(runnable)
    result = Orchestrator().run(pipeline)
    assert len(result.blueprint_results) == 1

    output_path = Path(result.blueprint_results[0].output_path)
    assert output_path.is_file()
    assert output_path.name == "sales_enriched_export.csv"
    assert output_path.read_text(encoding="utf-8") == EXPECTED_CSV.read_text(
        encoding="utf-8"
    )
