"""Step 60 — acceptance re-check vs expanded kitchen-sink sampleConfig.

Re-runs acceptance 19–25 shapes (A–D, compound ON, import round-trip, G0)
against Option A `sampleConfig.json`, then builds the stakeholder pre-join
path (null/zero → default → Match columns) end-to-end through Config UI
assemble → parent validate + run.
"""

from __future__ import annotations

import json
import shutil
import uuid
from copy import deepcopy
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.api.dependencies import get_session_store
from backend.app import create_app
from backend.domain.assembler import assemble_engine_config
from backend.storage.session_store import SessionStore
from backend.validation.g0 import validate_g0
from csv_data_transformer.pipeline.orchestrator import Orchestrator
from csv_data_transformer.pipeline.validator import (
    validate_config_schema,
    validate_config_schema_dict,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
SAMPLE_CONFIG = REPO_ROOT / "sampleConfig.json"
INPUT_DIR = REPO_ROOT / "data" / "input"
ADVANCED_BLUEPRINT_ID = "bp_advanced_multi_source_transforms"


@pytest.fixture()
def client(tmp_path: Path):
    store = SessionStore(base_dir=tmp_path / "sessions")
    app = create_app()
    app.dependency_overrides[get_session_store] = lambda: store
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def _id() -> str:
    return str(uuid.uuid4())


def _source(
    file_id: str,
    name: str,
    alias: str,
    columns: list[str],
) -> dict[str, Any]:
    return {
        "id": file_id,
        "fileName": name,
        "alias": alias,
        "connectionRef": "local_file_system",
        "columns": [{"name": column, "inferredType": "string"} for column in columns],
        "sampleRows": [],
    }


def _mapping(
    target: str,
    source: str,
    *,
    source_type: str = "DIRECT",
) -> dict[str, Any]:
    return {
        "id": _id(),
        "targetColumn": target,
        "sourceType": source_type,
        "sourceValue": source,
        "castTo": "str",
        "isNullable": True,
        "defaultValue": "",
    }


def _predicate(
    left: str,
    right: str,
    *,
    operator: str = "==",
    right_type: str = "column",
) -> dict[str, Any]:
    return {
        "id": _id(),
        "kind": "predicate",
        "left": left,
        "operator": operator,
        "right": right,
        "rightType": right_type,
    }


def _group(logic: str, conditions: list[dict[str, Any]]) -> dict[str, Any]:
    return {
        "id": _id(),
        "kind": "group",
        "logic": logic,
        "conditions": conditions,
    }


def _blueprint_shell(
    *,
    bp_id: str,
    blueprint_id: str,
    label: str,
    sequence: int,
    root_id: str,
    root_alias: str,
    included: list[str],
    target_file: str,
    target_columns: list[str],
) -> dict[str, Any]:
    return {
        "id": bp_id,
        "blueprintId": blueprint_id,
        "label": label,
        "sequenceOrder": sequence,
        "target": {
            "fileName": target_file,
            "columns": [{"id": _id(), "name": name} for name in target_columns],
        },
        "sources": {
            "rootSourceFileId": root_id,
            "rootAlias": root_alias,
            "includedSourceFileIds": included,
        },
        "rootPreFilters": [],
        "pendingSourcePreFilters": {},
        "preJoinKeys": [],
        "joins": [],
        "derivations": [],
        "postFilters": [],
        "mappings": [],
    }


def _put_and_generate(
    client: TestClient,
    workspace: dict[str, Any],
) -> dict[str, Any]:
    session_id = client.post("/api/v1/session").json()["sessionId"]
    put = client.put(f"/api/v1/session/{session_id}/workspace", json=workspace)
    assert put.status_code == 200, put.text
    generated = client.post(
        "/api/v1/config/generate",
        json={"sessionId": session_id},
    )
    assert generated.status_code == 200, generated.text
    config = generated.json()["config"]
    validate_g0(config)
    return config


def use_case_a() -> dict[str, Any]:
    src = _id()
    bp = _id()
    workspace_bp = _blueprint_shell(
        bp_id=bp,
        blueprint_id="bp_acc_a",
        label="Use case A",
        sequence=1,
        root_id=src,
        root_alias="emp",
        included=[src],
        target_file="employees_export.csv",
        target_columns=["employee_id", "email"],
    )
    workspace_bp["mappings"] = [
        _mapping("employee_id", "emp.id"),
        _mapping("email", "emp.email"),
    ]
    return {
        "metadata": {
            "migrationId": "mig_acc_a",
            "clientId": "client_demo",
            "version": "1.0.0",
        },
        "activeBlueprintId": bp,
        "blueprints": [workspace_bp],
        "sourceFiles": [
            _source(
                src,
                "employees.csv",
                "emp",
                ["id", "first_name", "last_name", "email", "department_id", "full_name"],
            )
        ],
        "targetFiles": [],
    }


def use_case_b_compound_on() -> dict[str, Any]:
    """Acceptance 20 — join with nested AND/OR ON groups."""
    emp = _id()
    dept = _id()
    bp = _id()
    workspace_bp = _blueprint_shell(
        bp_id=bp,
        blueprint_id="bp_acc_b",
        label="Use case B",
        sequence=1,
        root_id=emp,
        root_alias="emp",
        included=[emp, dept],
        target_file="employees_with_department.csv",
        target_columns=["employee_id", "department_name"],
    )
    workspace_bp["joins"] = [
        {
            "id": _id(),
            "joinType": "LEFT",
            "sourceFileId": dept,
            "alias": "dept",
            "conditions": [
                _group(
                    "AND",
                    [
                        _predicate("emp.department_id", "dept.id"),
                        _group(
                            "OR",
                            [
                                _predicate("emp.department_id", "dept.id"),
                                _predicate(
                                    "dept.name",
                                    "Sales",
                                    operator="!=",
                                    right_type="literal",
                                ),
                            ],
                        ),
                    ],
                )
            ],
            "preFilters": [],
        }
    ]
    workspace_bp["mappings"] = [
        _mapping("employee_id", "emp.id"),
        _mapping("department_name", "dept.name"),
    ]
    return {
        "metadata": {
            "migrationId": "mig_acc_b",
            "clientId": "client_demo",
            "version": "1.0.0",
        },
        "activeBlueprintId": bp,
        "blueprints": [workspace_bp],
        "sourceFiles": [
            _source(emp, "employees.csv", "emp", ["id", "department_id", "full_name"]),
            _source(dept, "departments.csv", "dept", ["id", "name"]),
        ],
        "targetFiles": [],
    }


def use_case_c() -> dict[str, Any]:
    emp = _id()
    dept = _id()
    bp1 = _id()
    bp2 = _id()
    first = _blueprint_shell(
        bp_id=bp1,
        blueprint_id="bp_acc_c_emp",
        label="Employees out",
        sequence=1,
        root_id=emp,
        root_alias="emp",
        included=[emp],
        target_file="out_emp.csv",
        target_columns=["id"],
    )
    first["mappings"] = [_mapping("id", "emp.id")]
    second = _blueprint_shell(
        bp_id=bp2,
        blueprint_id="bp_acc_c_dept",
        label="Departments out",
        sequence=2,
        root_id=dept,
        root_alias="dept",
        included=[dept],
        target_file="out_dept.csv",
        target_columns=["name"],
    )
    second["mappings"] = [_mapping("name", "dept.name")]
    return {
        "metadata": {
            "migrationId": "mig_acc_c",
            "clientId": "client_demo",
            "version": "1.0.0",
        },
        "activeBlueprintId": bp1,
        "blueprints": [first, second],
        "sourceFiles": [
            _source(emp, "employees.csv", "emp", ["id", "email"]),
            _source(dept, "departments.csv", "dept", ["id", "name"]),
        ],
        "targetFiles": [],
    }


def use_case_d() -> dict[str, Any]:
    emp = _id()
    bp1 = _id()
    bp2 = _id()
    first = _blueprint_shell(
        bp_id=bp1,
        blueprint_id="bp_acc_d_ids",
        label="IDs only",
        sequence=1,
        root_id=emp,
        root_alias="emp",
        included=[emp],
        target_file="ids.csv",
        target_columns=["employee_id"],
    )
    first["mappings"] = [_mapping("employee_id", "emp.id")]
    second = _blueprint_shell(
        bp_id=bp2,
        blueprint_id="bp_acc_d_names",
        label="Names only",
        sequence=2,
        root_id=emp,
        root_alias="emp",
        included=[emp],
        target_file="names.csv",
        target_columns=["full_name"],
    )
    second["mappings"] = [_mapping("full_name", "emp.full_name")]
    return {
        "metadata": {
            "migrationId": "mig_acc_d",
            "clientId": "client_demo",
            "version": "1.0.0",
        },
        "activeBlueprintId": bp1,
        "blueprints": [first, second],
        "sourceFiles": [
            _source(emp, "employees.csv", "emp", ["id", "full_name", "email"]),
        ],
        "targetFiles": [],
    }


def stakeholder_pre_join_workspace() -> dict[str, Any]:
    """
    Null/zero → default → Match columns path (§5.3.4 / step 50 recipe).

    Emits engine-native CASE (step 61). Join ON stays a single merge-safe equality.
    """
    emp = _id()
    dept = _id()
    bp = _id()
    workspace_bp = _blueprint_shell(
        bp_id=bp,
        blueprint_id="bp_stakeholder_prejoin",
        label="Stakeholder pre-join",
        sequence=1,
        root_id=emp,
        root_alias="emp",
        included=[emp, dept],
        target_file="employees_with_effective_dept.csv",
        target_columns=["employee_id", "department_name"],
    )
    workspace_bp["preJoinKeys"] = [
        {
            "id": _id(),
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
                        "id": _id(),
                        "when": {
                            "id": _id(),
                            "kind": "group",
                            "logic": "OR",
                            "conditions": [
                                {
                                    "id": _id(),
                                    "kind": "predicate",
                                    "left": "emp.department_id",
                                    "operator": "IS_NULL",
                                    "right": "",
                                    "rightType": "literal",
                                },
                                {
                                    "id": _id(),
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
    ]
    workspace_bp["joins"] = [
        {
            "id": _id(),
            "joinType": "LEFT",
            "sourceFileId": dept,
            "alias": "dept",
            "conditions": [
                _predicate("emp.effective_department_id", "dept.id"),
            ],
            "preFilters": [],
        }
    ]
    workspace_bp["mappings"] = [
        _mapping("employee_id", "emp.id"),
        _mapping("department_name", "dept.name"),
    ]
    return {
        "metadata": {
            "migrationId": "mig_acc_prejoin",
            "clientId": "client_demo",
            "version": "1.0.0",
        },
        "activeBlueprintId": bp,
        "blueprints": [workspace_bp],
        "sourceFiles": [
            _source(
                emp,
                "employees.csv",
                "emp",
                ["id", "department_id", "full_name", "first_name", "last_name", "email"],
            ),
            _source(dept, "departments.csv", "dept", ["id", "name"]),
        ],
        "targetFiles": [],
    }


def test_acceptance_19_use_case_a(client: TestClient) -> None:
    config = _put_and_generate(client, use_case_a())
    assert config["migration_id"] == "mig_acc_a"
    assert len(config["blueprints"]) == 1
    assert config["blueprints"][0]["sources"]["joins"] == []


def test_acceptance_20_compound_on(client: TestClient) -> None:
    config = _put_and_generate(client, use_case_b_compound_on())
    joins = config["blueprints"][0]["sources"]["joins"]
    assert len(joins) == 1
    blob = json.dumps(joins[0]["conditions"])
    assert '"AND"' in blob and '"OR"' in blob
    assert "CASE" not in blob.upper()


def test_acceptance_21_use_case_c(client: TestClient) -> None:
    config = _put_and_generate(client, use_case_c())
    roots = {
        bp["sources"]["root_table"]["file_name"] for bp in config["blueprints"]
    }
    assert roots == {"employees.csv", "departments.csv"}


def test_acceptance_22_use_case_d(client: TestClient) -> None:
    config = _put_and_generate(client, use_case_d())
    roots = {
        bp["sources"]["root_table"]["file_name"] for bp in config["blueprints"]
    }
    maps = [bp["mappings"][0]["source_value"] for bp in config["blueprints"]]
    assert roots == {"employees.csv"}
    assert set(maps) == {"emp.id", "emp.full_name"}


def test_acceptance_24_25_kitchen_sink_import_round_trip(client: TestClient) -> None:
    sample = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    validate_g0(sample)

    session_id = client.post("/api/v1/session").json()["sessionId"]
    imported = client.post(
        "/api/v1/config/import",
        json={"sessionId": session_id, "config": sample},
    )
    assert imported.status_code == 200, imported.text
    workspace = imported.json()["workspace"]
    assert len(workspace["blueprints"]) == 5
    assert len(workspace["sourceFiles"]) == 3

    advanced = next(
        bp
        for bp in workspace["blueprints"]
        if bp["blueprintId"] == ADVANCED_BLUEPRINT_ID
    )
    assert [join["alias"] for join in advanced["joins"]] == ["dept", "loc"]
    assert advanced["joins"][0]["conditions"][1]["kind"] == "group"
    assert advanced["joins"][0]["conditions"][1]["logic"] == "OR"
    assert [node["kind"] for node in advanced["postFilters"]] == [
        "group",
        "expression",
    ]
    assert advanced["preJoinKeys"][0]["outputName"] == "effective_department_id"

    generated = client.post(
        "/api/v1/config/generate",
        json={"sessionId": session_id},
    )
    assert generated.status_code == 200, generated.text
    rebuilt = generated.json()["config"]
    validate_g0(rebuilt)
    assert len(rebuilt["blueprints"]) == 5
    assert rebuilt["migration_id"] == sample["migration_id"]

    rebuilt_advanced = next(
        bp
        for bp in rebuilt["blueprints"]
        if bp["blueprint_id"] == ADVANCED_BLUEPRINT_ID
    )
    # Dual post-filters (step 58) + dialect freeze (step 59).
    assert rebuilt_advanced["post_filters"] == sample["blueprints"][2]["post_filters"]
    assert "__" not in json.dumps(rebuilt_advanced["pre_filters"])
    assert "__" not in json.dumps(rebuilt_advanced["post_filters"])
    join_blob = json.dumps(rebuilt_advanced["sources"]["joins"])
    assert '"OR"' in join_blob
    assert "CASE" not in join_blob.upper()


def test_acceptance_25_g0_on_supported_scenarios(client: TestClient) -> None:
    for workspace in (
        use_case_a(),
        use_case_b_compound_on(),
        use_case_c(),
        use_case_d(),
        stakeholder_pre_join_workspace(),
    ):
        _put_and_generate(client, workspace)

    sample = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    validated = client.post("/api/v1/config/validate", json={"config": sample})
    assert validated.status_code == 200, validated.text


def test_step_60_stakeholder_prejoin_export_parent_validate_and_run(
    tmp_path: Path,
) -> None:
    """Build UI stakeholder path → export → parent validate + run succeeds."""
    workspace = stakeholder_pre_join_workspace()
    exported = assemble_engine_config(
        workspace,
        base_path=str(INPUT_DIR),
        target_path=str(tmp_path / "unused"),
    )
    validate_g0(exported)

    blueprint = exported["blueprints"][0]
    assert blueprint["pre_join_derivations"] == [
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
    assert blueprint["sources"]["joins"][0]["conditions"] == [
        {
            "left": "emp.effective_department_id",
            "operator": "==",
            "right": "dept.id",
            "right_type": "column",
        }
    ]
    assert "CASE" not in json.dumps(blueprint["sources"]["joins"][0]["conditions"])

    input_dir = tmp_path / "input"
    output_dir = tmp_path / "output"
    input_dir.mkdir()
    output_dir.mkdir()
    for file_name in ("employees.csv", "departments.csv"):
        shutil.copy(INPUT_DIR / file_name, input_dir / file_name)

    runnable = deepcopy(exported)
    runnable["connections"]["local_file_system"]["base_path"] = str(input_dir)
    runnable["connections"]["local_file_system"]["target_path"] = str(output_dir)

    validate_config_schema_dict(runnable)
    pipeline = validate_config_schema(runnable)
    result = Orchestrator().run(pipeline)
    assert len(result.blueprint_results) == 1

    out_path = Path(result.blueprint_results[0].output_path)
    assert out_path.is_file()
    lines = out_path.read_text(encoding="utf-8").strip().splitlines()
    # Header + Alice/Bob/Carol/Dave (Dave remapped 0 → 10 Engineering).
    assert len(lines) == 5
    body = "\n".join(lines[1:])
    assert "Engineering" in body
