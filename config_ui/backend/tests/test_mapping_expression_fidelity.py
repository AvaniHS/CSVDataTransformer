"""Step 62 — mapping EXPRESSION fidelity (quoted literal vs formula)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from backend.domain.assembler import assemble_engine_config
from backend.domain.hydrator import hydrate_workspace_from_config
from backend.domain.mapping_expressions import is_quoted_string_literal
from backend.validation.g0 import validate_g0

REPO_ROOT = Path(__file__).resolve().parents[3]
SAMPLE_CONFIG = REPO_ROOT / "sampleConfig.json"
MANUAL_ADVANCED = REPO_ROOT / "samples" / "manual_advanced" / "config.json"


def _mapping_shape(item: dict[str, Any]) -> dict[str, Any]:
    return {
        "target_column": item["target_column"],
        "source_type": item["source_type"],
        "source_value": item["source_value"],
        "cast_to": item["cast_to"],
        "is_nullable": item["is_nullable"],
        "default_value": item.get("default_value"),
    }


def test_quoted_literal_classifier() -> None:
    assert is_quoted_string_literal("'MANUAL_TEST'")
    assert is_quoted_string_literal("'CSV_TRANSFORMER'")
    assert not is_quoted_string_literal("ord.qty.where(ord.qty < 0)")
    assert not is_quoted_string_literal('"a" + "b"')
    assert not is_quoted_string_literal("gam.country_code.fillna('USA')")


def test_manual_advanced_expression_mappings_round_trip() -> None:
    sample = json.loads(MANUAL_ADVANCED.read_text(encoding="utf-8"))
    validate_g0(sample)
    workspace = hydrate_workspace_from_config(sample)

    mappings_ui = {
        row["targetColumn"]: row for row in workspace["blueprints"][0]["mappings"]
    }
    assert mappings_ui["data_source"]["sourceType"] == "CONSTANT"
    assert mappings_ui["data_source"]["sourceValue"] == "MANUAL_TEST"
    assert mappings_ui["future_expansion_field"]["sourceType"] == "EXPRESSION"
    assert (
        mappings_ui["future_expansion_field"]["sourceValue"]
        == "ord.qty.where(ord.qty < 0)"
    )

    rebuilt = assemble_engine_config(workspace)
    validate_g0(rebuilt)

    original = {
        item["target_column"]: _mapping_shape(item)
        for item in sample["blueprints"][0]["mappings"]
        if item["source_type"] == "EXPRESSION"
    }
    generated = {
        item["target_column"]: _mapping_shape(item)
        for item in rebuilt["blueprints"][0]["mappings"]
        if item["source_type"] == "EXPRESSION"
    }
    assert generated == original
    assert generated["data_source"]["source_value"] == "'MANUAL_TEST'"
    assert (
        generated["future_expansion_field"]["source_value"]
        == "ord.qty.where(ord.qty < 0)"
    )


def test_kitchen_sink_quoted_constant_still_round_trips() -> None:
    sample = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    workspace = hydrate_workspace_from_config(sample)
    advanced = next(
        bp
        for bp in workspace["blueprints"]
        if bp["blueprintId"] == "bp_advanced_multi_source_transforms"
    )
    source_system = next(
        row for row in advanced["mappings"] if row["targetColumn"] == "source_system"
    )
    assert source_system["sourceType"] == "CONSTANT"
    assert source_system["sourceValue"] == "CSV_TRANSFORMER"

    rebuilt = assemble_engine_config(workspace)
    rebuilt_advanced = next(
        bp
        for bp in rebuilt["blueprints"]
        if bp["blueprint_id"] == "bp_advanced_multi_source_transforms"
    )
    original = next(
        item
        for item in sample["blueprints"]
        if item["blueprint_id"] == "bp_advanced_multi_source_transforms"
    )
    assert _mapping_shape(rebuilt_advanced["mappings"][-1]) == _mapping_shape(
        original["mappings"][-1]
    )


def test_ui_expression_mode_exports_formula_without_quoting() -> None:
    workspace = {
        "metadata": {
            "migrationId": "mig_expr_map",
            "clientId": "client_demo",
            "version": "1.0.0",
        },
        "blueprints": [
            {
                "id": "bp-1",
                "blueprintId": "bp_expr_map",
                "label": "Expr map",
                "sequenceOrder": 1,
                "target": {
                    "fileName": "out.csv",
                    "columns": [
                        {"id": "c1", "name": "flag"},
                        {"id": "c2", "name": "label"},
                    ],
                },
                "sources": {
                    "rootSourceFileId": "src-ord",
                    "rootAlias": "ord",
                    "includedSourceFileIds": ["src-ord"],
                },
                "rootPreFilters": [],
                "pendingSourcePreFilters": {},
                "preJoinKeys": [],
                "joins": [],
                "derivations": [],
                "postFilters": [],
                "mappings": [
                    {
                        "id": "m1",
                        "targetColumn": "flag",
                        "sourceType": "EXPRESSION",
                        "sourceValue": "ord.qty.where(ord.qty < 0)",
                        "castTo": "str",
                        "isNullable": True,
                        "defaultValue": "",
                    },
                    {
                        "id": "m2",
                        "targetColumn": "label",
                        "sourceType": "CONSTANT",
                        "sourceValue": "MANUAL_TEST",
                        "castTo": "str",
                        "isNullable": False,
                        "defaultValue": "",
                    },
                ],
            }
        ],
        "sourceFiles": [
            {
                "id": "src-ord",
                "fileName": "orders.csv",
                "alias": "ord",
                "connectionRef": "local_file_system",
                "columns": [{"name": "qty", "inferredType": "number"}],
                "sampleRows": [],
            }
        ],
        "targetFiles": [],
    }

    config = assemble_engine_config(workspace)
    validate_g0(config)
    assert config["blueprints"][0]["mappings"] == [
        {
            "target_column": "flag",
            "source_type": "EXPRESSION",
            "source_value": "ord.qty.where(ord.qty < 0)",
            "cast_to": "str",
            "is_nullable": True,
        },
        {
            "target_column": "label",
            "source_type": "EXPRESSION",
            "source_value": "'MANUAL_TEST'",
            "cast_to": "str",
            "is_nullable": False,
        },
    ]
