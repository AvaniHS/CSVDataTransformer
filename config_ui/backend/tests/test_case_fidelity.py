"""Step 61 — native CASE derivation / pre-join fidelity."""

from __future__ import annotations

import json
import shutil
from copy import deepcopy
from pathlib import Path
from typing import Any

import pytest

from backend.domain.assembler import assemble_engine_config
from backend.domain.hydrator import hydrate_workspace_from_config
from backend.validation.g0 import validate_g0
from csv_data_transformer.pipeline.orchestrator import Orchestrator
from csv_data_transformer.pipeline.validator import (
    validate_config_schema,
    validate_config_schema_dict,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
SAMPLE_CONFIG = REPO_ROOT / "sampleConfig.json"
MANUAL_ADVANCED = REPO_ROOT / "samples" / "manual_advanced" / "config.json"
INPUT_DIR = REPO_ROOT / "data" / "input"
MANUAL_INPUT = REPO_ROOT / "samples" / "manual_advanced"


def _case_shape(item: dict[str, Any]) -> dict[str, Any]:
    return {
        "variable_name": item["variable_name"],
        "transform_type": item["transform_type"],
        "branches": item["branches"],
        "else": item.get("else"),
        "comment": item.get("comment"),
    }


def test_sample_config_case_round_trip_preserves_native_shape() -> None:
    sample = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    validate_g0(sample)
    workspace = hydrate_workspace_from_config(sample)
    rebuilt = assemble_engine_config(workspace)
    validate_g0(rebuilt)

    original = next(
        bp
        for bp in sample["blueprints"]
        if bp["blueprint_id"] == "bp_advanced_multi_source_transforms"
    )
    generated = next(
        bp
        for bp in rebuilt["blueprints"]
        if bp["blueprint_id"] == "bp_advanced_multi_source_transforms"
    )

    assert [_case_shape(item) for item in generated["pre_join_derivations"]] == [
        _case_shape(item) for item in original["pre_join_derivations"]
    ]
    original_case = [
        item for item in original["derivations"] if item["transform_type"] == "CASE"
    ]
    generated_case = [
        item for item in generated["derivations"] if item["transform_type"] == "CASE"
    ]
    assert [_case_shape(item) for item in generated_case] == [
        _case_shape(item) for item in original_case
    ]

    advanced = workspace["blueprints"][2]
    assert advanced["preJoinKeys"][0]["nativeCase"]["elseValue"] == "emp.department_id"
    assert advanced["preJoinKeys"][0]["advancedExpression"] == ""
    dept_kind = next(
        item
        for item in advanced["derivations"]
        if item["variableName"] == "dept_kind"
    )
    assert dept_kind["nativeCase"] is not None
    assert len(dept_kind["nativeCase"]["branches"]) == 2


def test_manual_advanced_case_round_trip_and_parent_run(tmp_path: Path) -> None:
    sample = json.loads(MANUAL_ADVANCED.read_text(encoding="utf-8"))
    validate_g0(sample)
    workspace = hydrate_workspace_from_config(sample)
    rebuilt = assemble_engine_config(workspace)
    validate_g0(rebuilt)

    original_bp = sample["blueprints"][0]
    rebuilt_bp = rebuilt["blueprints"][0]

    assert [_case_shape(item) for item in rebuilt_bp["pre_join_derivations"]] == [
        _case_shape(item) for item in original_bp["pre_join_derivations"]
    ]
    original_case = [
        item
        for item in original_bp["derivations"]
        if item["transform_type"] == "CASE"
    ]
    rebuilt_case = [
        item
        for item in rebuilt_bp["derivations"]
        if item["transform_type"] == "CASE"
    ]
    assert [_case_shape(item) for item in rebuilt_case] == [
        _case_shape(item) for item in original_case
    ]

    pre_join = workspace["blueprints"][0]["preJoinKeys"][0]
    assert pre_join["outputName"] == "effective_product_sku"
    assert pre_join["nativeCase"]["branches"][0]["then"] == "UNKNOWN"
    status_tier = next(
        item
        for item in workspace["blueprints"][0]["derivations"]
        if item["variableName"] == "status_tier"
    )
    assert status_tier["nativeCase"]["elseValue"] == "OTHER"

    # Parent validate + run on rebuilt CASE-faithful config.
    input_dir = tmp_path / "input"
    output_dir = tmp_path / "output"
    input_dir.mkdir()
    output_dir.mkdir()
    for name in ("sales_orders.csv", "products.csv", "regions.csv"):
        src = MANUAL_INPUT / "input" / name
        shutil.copy(src, input_dir / name)

    runnable = deepcopy(rebuilt)
    # Keep only mappings/types needed; point paths at sample inputs.
    connection = runnable["connections"]["local_file_system"]
    connection["base_path"] = str(input_dir)
    connection["target_path"] = str(output_dir)

    validate_config_schema_dict(runnable)
    pipeline = validate_config_schema(runnable)
    result = Orchestrator().run(pipeline)
    assert len(result.blueprint_results) == 1
    assert Path(result.blueprint_results[0].output_path).is_file()


def test_null_zero_recipe_exports_native_case() -> None:
    workspace = {
        "metadata": {
            "migrationId": "mig_case_recipe",
            "clientId": "client_demo",
            "version": "1.0.0",
        },
        "blueprints": [
            {
                "id": "bp-1",
                "blueprintId": "bp_case_recipe",
                "label": "CASE recipe",
                "sequenceOrder": 1,
                "target": {
                    "fileName": "out.csv",
                    "columns": [{"id": "c1", "name": "id"}],
                },
                "sources": {
                    "rootSourceFileId": "src-emp",
                    "rootAlias": "emp",
                    "includedSourceFileIds": ["src-emp", "src-dept"],
                },
                "rootPreFilters": [],
                "pendingSourcePreFilters": {},
                "preJoinKeys": [
                    {
                        "id": "pk-1",
                        "outputName": "effective_department_id",
                        "mode": "advanced",
                        "operation": "CASE_WHEN",
                        "args": [],
                        "pattern": "",
                        "replacement": "",
                        "advancedExpression": "",
                        "comment": "Null/zero → default 10 before merge",
                        "nativeCase": {
                            "elseValue": "emp.department_id",
                            "branches": [
                                {
                                    "id": "b1",
                                    "when": {
                                        "id": "g1",
                                        "kind": "group",
                                        "logic": "OR",
                                        "conditions": [
                                            {
                                                "id": "p1",
                                                "kind": "predicate",
                                                "left": "emp.department_id",
                                                "operator": "IS_NULL",
                                                "right": "",
                                                "rightType": "literal",
                                            },
                                            {
                                                "id": "p2",
                                                "kind": "predicate",
                                                "left": "emp.department_id",
                                                "operator": "==",
                                                "right": "0",
                                                "rightType": "literal",
                                            },
                                        ],
                                    },
                                    "then": 10,
                                }
                            ],
                        },
                    }
                ],
                "joins": [
                    {
                        "id": "j1",
                        "joinType": "LEFT",
                        "sourceFileId": "src-dept",
                        "alias": "dept",
                        "conditions": [
                            {
                                "id": "c1",
                                "kind": "predicate",
                                "left": "emp.effective_department_id",
                                "operator": "==",
                                "right": "dept.id",
                                "rightType": "column",
                            }
                        ],
                        "preFilters": [],
                    }
                ],
                "derivations": [],
                "postFilters": [],
                "mappings": [
                    {
                        "id": "m1",
                        "targetColumn": "id",
                        "sourceType": "DIRECT",
                        "sourceValue": "emp.id",
                        "castTo": "str",
                        "isNullable": True,
                        "defaultValue": "",
                    }
                ],
            }
        ],
        "sourceFiles": [
            {
                "id": "src-emp",
                "fileName": "employees.csv",
                "alias": "emp",
                "connectionRef": "local_file_system",
                "columns": [{"name": "id", "inferredType": "string"}, {"name": "department_id", "inferredType": "string"}],
                "sampleRows": [],
            },
            {
                "id": "src-dept",
                "fileName": "departments.csv",
                "alias": "dept",
                "connectionRef": "local_file_system",
                "columns": [{"name": "id", "inferredType": "string"}],
                "sampleRows": [],
            },
        ],
        "targetFiles": [],
    }

    config = assemble_engine_config(workspace)
    validate_g0(config)
    assert config["blueprints"][0]["pre_join_derivations"] == [
        {
            "variable_name": "effective_department_id",
            "transform_type": "CASE",
            "branches": [
                {
                    "when": {
                        "logic": "OR",
                        "conditions": [
                            {
                                "left": "emp.department_id",
                                "operator": "IS_NULL",
                            },
                            {
                                "left": "emp.department_id",
                                "operator": "==",
                                "right": 0,
                                "right_type": "literal",
                            },
                        ],
                    },
                    "then": 10,
                }
            ],
            "else": "emp.department_id",
            "comment": "Null/zero → default 10 before merge",
        }
    ]
