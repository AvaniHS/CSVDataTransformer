"""Phase 5 pipeline integration tests."""

from __future__ import annotations

import json
import shutil
from copy import deepcopy
from pathlib import Path

import pandas as pd
import pytest

from csv_data_transformer.pipeline.orchestrator import Orchestrator

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SAMPLE_CONFIG = PROJECT_ROOT / "sampleConfig.json"
USE_CASE_D_CONFIG = Path(__file__).resolve().parents[1] / "fixtures" / "use_case_d_split.json"
INPUT_DIR = PROJECT_ROOT / "data" / "input"


def _load_config(path: Path) -> dict:
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def _prepare_workspace(
    tmp_path: Path,
    *,
    source_files: list[str],
    config: dict,
) -> tuple[Path, dict]:
    input_dir = tmp_path / "input"
    output_dir = tmp_path / "output"
    input_dir.mkdir()
    output_dir.mkdir()

    for file_name in source_files:
        shutil.copy(INPUT_DIR / file_name, input_dir / file_name)

    workspace_config = deepcopy(config)
    connection = workspace_config["connections"]["local_file_system"]
    connection["base_path"] = str(input_dir)
    connection["target_path"] = str(output_dir)
    return tmp_path, workspace_config


@pytest.fixture
def orchestrator() -> Orchestrator:
    return Orchestrator()


def test_use_case_a_single_file_transform(orchestrator: Orchestrator, tmp_path: Path) -> None:
    config = _load_config(SAMPLE_CONFIG)
    config["blueprints"] = [config["blueprints"][0]]

    workspace, workspace_config = _prepare_workspace(
        tmp_path,
        source_files=["employees.csv"],
        config=config,
    )

    result = orchestrator.run(
        workspace_config,
        api_mode=True,
        workspace_root=workspace,
        uploaded_files={"employees.csv"},
    )

    assert len(result.blueprint_results) == 1
    output_path = result.blueprint_results[0].output_path
    assert output_path.name == "employees_export.csv"
    assert output_path.exists()

    output_df = pd.read_csv(output_path)
    assert len(output_df) == 4
    assert list(output_df.columns) == ["employee_id", "first_name", "last_name", "email"]


def test_use_case_b_multi_file_join(orchestrator: Orchestrator, tmp_path: Path) -> None:
    config = _load_config(SAMPLE_CONFIG)
    config["blueprints"] = [config["blueprints"][1]]

    workspace, workspace_config = _prepare_workspace(
        tmp_path,
        source_files=["employees.csv", "departments.csv"],
        config=config,
    )

    result = orchestrator.run(
        workspace_config,
        api_mode=True,
        workspace_root=workspace,
        uploaded_files={"employees.csv", "departments.csv"},
    )

    output_df = pd.read_csv(result.blueprint_results[0].output_path)
    assert len(output_df) == 4
    assert "department_name" in output_df.columns
    assert output_df.loc[0, "department_name"] == "Engineering"


def test_join_pre_filters_reduce_lookup_before_merge(orchestrator: Orchestrator, tmp_path: Path) -> None:
    config = _load_config(SAMPLE_CONFIG)
    config["blueprints"] = [config["blueprints"][1]]
    join = config["blueprints"][0]["sources"]["joins"][0]
    join["pre_filters"] = [
        {
            "left": "dept.id",
            "operator": "==",
            "right": 20,
            "right_type": "literal",
        }
    ]

    workspace, workspace_config = _prepare_workspace(
        tmp_path,
        source_files=["employees.csv", "departments.csv"],
        config=config,
    )

    result = orchestrator.run(
        workspace_config,
        api_mode=True,
        workspace_root=workspace,
        uploaded_files={"employees.csv", "departments.csv"},
    )

    output_df = pd.read_csv(result.blueprint_results[0].output_path)
    bob = output_df[output_df["employee_name"] == "Bob Jones"].iloc[0]
    alice = output_df[output_df["employee_name"] == "Alice Smith"].iloc[0]

    assert bob["department_name"] == "Sales"
    assert pd.isna(alice["department_name"]) or alice["department_name"] == ""


def test_pre_join_derivations_case_key_then_join(orchestrator: Orchestrator, tmp_path: Path) -> None:
    """Phase 9.9 — null/zero-style CASE key materializes before join ON."""
    config = _load_config(SAMPLE_CONFIG)
    config["blueprints"] = [config["blueprints"][1]]
    bp = config["blueprints"][0]
    bp["pre_join_derivations"] = [
        {
            "variable_name": "effective_department_id",
            "transform_type": "CASE",
            "branches": [
                {
                    "when": {
                        "logic": "OR",
                        "conditions": [
                            {"left": "emp.department_id", "operator": "IS_NULL"},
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
        }
    ]
    bp["sources"]["joins"][0]["conditions"] = [
        {
            "left": "emp.effective_department_id",
            "operator": "==",
            "right": "dept.id",
            "right_type": "column",
        }
    ]

    workspace, workspace_config = _prepare_workspace(
        tmp_path,
        source_files=["employees.csv", "departments.csv"],
        config=config,
    )

    result = orchestrator.run(
        workspace_config,
        api_mode=True,
        workspace_root=workspace,
        uploaded_files={"employees.csv", "departments.csv"},
    )

    output_df = pd.read_csv(result.blueprint_results[0].output_path)
    assert len(output_df) == 4
    assert output_df.loc[0, "department_name"] == "Engineering"
    dave = output_df[output_df["employee_name"] == "Dave Nguyen"].iloc[0]
    assert dave["department_name"] == "Engineering"


def test_root_and_join_pre_filters_with_pre_join_keys(
    orchestrator: Orchestrator,
    tmp_path: Path,
) -> None:
    """Phase 9.11 — nested root pre_filters + join pre_filters coexist with pre_join keys."""
    config = _load_config(SAMPLE_CONFIG)
    config["blueprints"] = [config["blueprints"][1]]
    bp = config["blueprints"][0]
    bp["pre_filters"] = [
        {
            "logic": "AND",
            "conditions": [
                {"left": "emp.department_id", "operator": "IS_NOT_NULL"},
                {
                    "logic": "OR",
                    "conditions": [
                        {
                            "left": "emp.department_id",
                            "operator": "IN",
                            "right": [10, 20],
                            "right_type": "literal",
                        },
                        {
                            "left": "emp.first_name",
                            "operator": "LIKE",
                            "right": "A%",
                            "right_type": "literal",
                        },
                    ],
                },
            ],
        }
    ]
    bp["pre_join_derivations"] = [
        {
            "variable_name": "effective_department_id",
            "transform_type": "CASE",
            "branches": [
                {
                    "when": {
                        "left": "emp.department_id",
                        "operator": "IS_NULL",
                    },
                    "then": 10,
                }
            ],
            "else": "emp.department_id",
        }
    ]
    bp["sources"]["joins"][0]["pre_filters"] = [
        {
            "logic": "OR",
            "conditions": [
                {
                    "left": "dept.name",
                    "operator": "LIKE",
                    "right": "%Eng%",
                    "right_type": "literal",
                },
                {
                    "left": "dept.id",
                    "operator": "==",
                    "right": 20,
                    "right_type": "literal",
                },
            ],
        }
    ]
    bp["sources"]["joins"][0]["conditions"] = [
        {
            "left": "emp.effective_department_id",
            "operator": "==",
            "right": "dept.id",
            "right_type": "column",
        }
    ]

    workspace, workspace_config = _prepare_workspace(
        tmp_path,
        source_files=["employees.csv", "departments.csv"],
        config=config,
    )

    result = orchestrator.run(
        workspace_config,
        api_mode=True,
        workspace_root=workspace,
        uploaded_files={"employees.csv", "departments.csv"},
    )

    output_df = pd.read_csv(result.blueprint_results[0].output_path)
    # Carol (dept 30) removed by root pre_filters; Alice→Engineering, Bob→Sales via join pre_filters.
    assert len(output_df) == 2
    by_name = output_df.set_index("employee_name")
    assert by_name.loc["Alice Smith", "department_name"] == "Engineering"
    assert by_name.loc["Bob Jones", "department_name"] == "Sales"


def test_pre_join_nested_on_and_case_like_derivations(
    orchestrator: Orchestrator,
    tmp_path: Path,
) -> None:
    """Phase 9.12 — pre-join key → equality ON + nested post-merge LIKE; post-join CASE/LIKE."""
    config = _load_config(SAMPLE_CONFIG)
    config["blueprints"] = [config["blueprints"][1]]
    bp = config["blueprints"][0]

    bp["pre_join_derivations"] = [
        {
            "variable_name": "effective_department_id",
            "transform_type": "CASE",
            "branches": [
                {
                    "when": {
                        "logic": "OR",
                        "conditions": [
                            {"left": "emp.department_id", "operator": "IS_NULL"},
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
        }
    ]
    bp["sources"]["joins"][0]["conditions"] = [
        {
            "left": "emp.effective_department_id",
            "operator": "==",
            "right": "dept.id",
            "right_type": "column",
        },
        {
            "logic": "OR",
            "conditions": [
                {
                    "left": "dept.name",
                    "operator": "LIKE",
                    "right": "%Eng%",
                    "right_type": "literal",
                },
                {
                    "left": "dept.name",
                    "operator": "LIKE",
                    "right": "%Market%",
                    "right_type": "literal",
                },
            ],
        },
    ]
    bp["derivations"] = [
        {
            "variable_name": "dept_kind",
            "transform_type": "CASE",
            "branches": [
                {
                    "when": {
                        "left": "dept.name",
                        "operator": "LIKE",
                        "right": "%Eng%",
                        "right_type": "literal",
                    },
                    "then": "engineering",
                }
            ],
            "else": "other",
        },
        {
            "variable_name": "email_local",
            "transform_type": "REGEXP_REPLACE",
            "source": "emp.email",
            "pattern": "@.*$",
            "replacement": "",
        },
    ]
    bp["mappings"] = [
        {
            "target_column": "employee_id",
            "source_type": "DIRECT",
            "source_value": "emp.id",
            "cast_to": "str",
            "is_nullable": False,
        },
        {
            "target_column": "employee_name",
            "source_type": "DIRECT",
            "source_value": "emp.full_name",
            "cast_to": "str",
            "is_nullable": False,
        },
        {
            "target_column": "department_name",
            "source_type": "DIRECT",
            "source_value": "dept.name",
            "cast_to": "str",
            "is_nullable": True,
        },
        {
            "target_column": "dept_kind",
            "source_type": "DERIVED",
            "source_value": "deriv.dept_kind",
            "cast_to": "str",
            "is_nullable": False,
        },
        {
            "target_column": "email_local",
            "source_type": "DERIVED",
            "source_value": "deriv.email_local",
            "cast_to": "str",
            "is_nullable": True,
        },
    ]

    workspace, workspace_config = _prepare_workspace(
        tmp_path,
        source_files=["employees.csv", "departments.csv"],
        config=config,
    )

    result = orchestrator.run(
        workspace_config,
        api_mode=True,
        workspace_root=workspace,
        uploaded_files={"employees.csv", "departments.csv"},
    )

    output_df = pd.read_csv(result.blueprint_results[0].output_path)
    # Bob/Sales dropped by nested post-merge OR (Eng OR Market only); Dave 0→10 Engineering.
    assert set(output_df["employee_name"].tolist()) == {
        "Alice Smith",
        "Carol Lee",
        "Dave Nguyen",
    }
    by_name = output_df.set_index("employee_name")
    assert by_name.loc["Alice Smith", "department_name"] == "Engineering"
    assert by_name.loc["Alice Smith", "dept_kind"] == "engineering"
    assert by_name.loc["Alice Smith", "email_local"] == "alice"
    assert by_name.loc["Dave Nguyen", "department_name"] == "Engineering"
    assert by_name.loc["Dave Nguyen", "dept_kind"] == "engineering"
    assert by_name.loc["Carol Lee", "department_name"] == "Marketing"
    assert by_name.loc["Carol Lee", "dept_kind"] == "other"


def test_use_case_c_multi_blueprint_multi_output(orchestrator: Orchestrator, tmp_path: Path) -> None:
    """Independent blueprints in one config → multiple target CSVs (ZIP when API)."""
    config = _load_config(SAMPLE_CONFIG)

    workspace, workspace_config = _prepare_workspace(
        tmp_path,
        source_files=["employees.csv", "departments.csv", "locations.csv"],
        config=config,
    )

    result = orchestrator.run(
        workspace_config,
        api_mode=True,
        workspace_root=workspace,
        uploaded_files={"employees.csv", "departments.csv", "locations.csv"},
    )

    assert len(result.blueprint_results) == 5
    output_names = {item.target_file_name for item in result.blueprint_results}
    assert output_names == {
        "employees_export.csv",
        "employees_with_department.csv",
        "employees_enriched.csv",
        "employees_active.csv",
        "employees_directory.csv",
    }


def test_use_case_d_single_source_split(orchestrator: Orchestrator, tmp_path: Path) -> None:
    config = _load_config(USE_CASE_D_CONFIG)

    workspace, workspace_config = _prepare_workspace(
        tmp_path,
        source_files=["employees.csv"],
        config=config,
    )

    result = orchestrator.run(
        workspace_config,
        api_mode=True,
        workspace_root=workspace,
        uploaded_files={"employees.csv"},
    )

    assert len(result.blueprint_results) == 2
    outputs = {item.target_file_name: item.output_path for item in result.blueprint_results}

    summary = pd.read_csv(outputs["employees_summary.csv"])
    contact = pd.read_csv(outputs["employees_contact.csv"])

    assert list(summary.columns) == ["employee_id", "full_name"]
    assert list(contact.columns) == ["employee_id", "email"]
    assert contact.loc[2, "email"] == "unknown@example.com"
