"""Phase 9 G0 unit tests — pre_join_derivations, nested join ON, post-filters.

Covers REQUIREMENTS.md Phase **9.8** (valid/invalid cases for §2.3.2 / §2.3.4 / §2.3.5).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from csv_data_transformer.config.json_reader import JsonConfigReader
from csv_data_transformer.engine.column_names import resolve_column_reference
from csv_data_transformer.exceptions import ConfigValidationError
from csv_data_transformer.pipeline.validator import validate_config_schema_dict

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SAMPLE_CONFIG = PROJECT_ROOT / "sampleConfig.json"


def _sample() -> dict[str, Any]:
    return json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))


def _write(tmp_path: Path, data: dict[str, Any]) -> Path:
    path = tmp_path / "config.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    return path


def _join_blueprint(data: dict[str, Any]) -> dict[str, Any]:
    data["blueprints"] = [data["blueprints"][1]]
    return data["blueprints"][0]


def _direct_blueprint(data: dict[str, Any]) -> dict[str, Any]:
    data["blueprints"] = [data["blueprints"][0]]
    return data["blueprints"][0]


# --- pre_join_derivations (valid / invalid) ---


def test_pre_join_case_expression_regexp_load(tmp_path: Path) -> None:
    data = _sample()
    bp = _join_blueprint(data)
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
                    "then": 1,
                }
            ],
            "else": "emp.department_id",
        },
        {
            "variable_name": "dept_key_note",
            "transform_type": "EXPRESSION",
            "expression": "emp.department_id",
        },
        {
            "variable_name": "email_digits",
            "transform_type": "REGEXP_REPLACE",
            "source": "emp.email",
            "pattern": "[^0-9]",
            "replacement": "",
        },
    ]
    bp["sources"]["joins"][0]["conditions"] = [
        {
            "left": "emp.effective_department_id",
            "operator": "==",
            "right": "dept.id",
            "right_type": "column",
        }
    ]
    config = JsonConfigReader().read(_write(tmp_path, data))
    assert len(config.blueprints[0].pre_join_derivations) == 3


def test_pre_join_duplicate_variable_name_rejected(tmp_path: Path) -> None:
    data = _sample()
    bp = _join_blueprint(data)
    bp["pre_join_derivations"] = [
        {
            "variable_name": "effective_department_id",
            "transform_type": "EXPRESSION",
            "expression": "emp.department_id",
        },
        {
            "variable_name": "effective_department_id",
            "transform_type": "EXPRESSION",
            "expression": "emp.department_id * 1",
        },
    ]
    with pytest.raises(ConfigValidationError) as exc_info:
        JsonConfigReader().read(_write(tmp_path, data))
    assert exc_info.value.gate == "G0"
    assert "Duplicate pre_join_derivations" in exc_info.value.message


def test_pre_join_expression_non_root_alias_rejected(tmp_path: Path) -> None:
    data = _sample()
    bp = _join_blueprint(data)
    bp["pre_join_derivations"] = [
        {
            "variable_name": "bad_key",
            "transform_type": "EXPRESSION",
            "expression": "dept.id",
        }
    ]
    with pytest.raises(ConfigValidationError) as exc_info:
        JsonConfigReader().read(_write(tmp_path, data))
    assert "Unknown alias 'dept'" in exc_info.value.message or "alias 'dept'" in exc_info.value.message


def test_schema_rejects_expression_filter_as_pre_join_item() -> None:
    data = _sample()
    data["blueprints"][0]["pre_join_derivations"] = [
        {"type": "expression", "value": "emp__id > 0"},
    ]
    with pytest.raises(ConfigValidationError) as exc_info:
        validate_config_schema_dict(data)
    assert exc_info.value.gate == "G0"


# --- nested join ON trees ---


def test_nested_join_on_merge_key_plus_or_group_accepted(tmp_path: Path) -> None:
    data = _sample()
    bp = _join_blueprint(data)
    bp["sources"]["joins"][0]["conditions"] = [
        {
            "left": "emp.department_id",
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
                    "logic": "AND",
                    "conditions": [
                        {
                            "left": "dept.id",
                            "operator": "IS_NOT_NULL",
                        },
                        {
                            "left": "emp.department_id",
                            "operator": "!=",
                            "right": 0,
                            "right_type": "literal",
                        },
                    ],
                },
            ],
        },
    ]
    config = JsonConfigReader().read(_write(tmp_path, data))
    assert len(config.blueprints[0].sources.joins[0].conditions) == 2


def test_nested_join_on_empty_group_rejected(tmp_path: Path) -> None:
    data = _sample()
    bp = _join_blueprint(data)
    bp["sources"]["joins"][0]["conditions"] = [
        {
            "left": "emp.department_id",
            "operator": "==",
            "right": "dept.id",
            "right_type": "column",
        },
        {"logic": "OR", "conditions": []},
    ]
    with pytest.raises(ConfigValidationError) as exc_info:
        JsonConfigReader().read(_write(tmp_path, data))
    assert exc_info.value.gate == "G0"
    message = exc_info.value.message.lower()
    assert "conditions" in message or "empty" in message or "not valid" in message


def test_join_on_expression_rejected_by_schema() -> None:
    data = _sample()
    bp = _join_blueprint(data)
    bp["sources"]["joins"][0]["conditions"] = [
        {"type": "expression", "value": "emp__department_id == dept__id"}
    ]
    with pytest.raises(ConfigValidationError) as exc_info:
        validate_config_schema_dict(data)
    assert exc_info.value.gate == "G0"


def test_pre_join_output_must_use_root_alias_on_join_on(tmp_path: Path) -> None:
    data = _sample()
    bp = _join_blueprint(data)
    bp["pre_join_derivations"] = [
        {
            "variable_name": "effective_department_id",
            "transform_type": "EXPRESSION",
            "expression": "emp.department_id",
        }
    ]
    bp["sources"]["joins"][0]["conditions"] = [
        {
            "left": "dept.effective_department_id",
            "operator": "==",
            "right": "dept.id",
            "right_type": "column",
        }
    ]
    with pytest.raises(ConfigValidationError) as exc_info:
        JsonConfigReader().read(_write(tmp_path, data))
    assert "Pre-join key" in exc_info.value.message


# --- post_filters: predicate vs expression on bare target columns ---


def test_post_filter_predicate_and_expression_mixed(tmp_path: Path) -> None:
    data = _sample()
    bp = _direct_blueprint(data)
    bp["post_filters"] = [
        {
            "left": "employee_id",
            "operator": "IS_NOT_NULL",
        },
        {
            "type": "expression",
            "value": "email != ''",
        },
    ]
    config = JsonConfigReader().read(_write(tmp_path, data))
    assert len(config.blueprints[0].post_filters) == 2


def test_post_filter_nested_or_group_accepted(tmp_path: Path) -> None:
    data = _sample()
    bp = _direct_blueprint(data)
    bp["post_filters"] = [
        {
            "logic": "OR",
            "conditions": [
                {
                    "left": "employee_id",
                    "operator": "==",
                    "right": "1",
                    "right_type": "literal",
                },
                {"left": "email", "operator": "IS_NOT_NULL"},
            ],
        }
    ]
    config = JsonConfigReader().read(_write(tmp_path, data))
    assert len(config.blueprints[0].post_filters) == 1


def test_post_filter_rejects_alias_column_predicate(tmp_path: Path) -> None:
    data = _sample()
    bp = _direct_blueprint(data)
    bp["post_filters"] = [
        {
            "left": "emp.id",
            "operator": "==",
            "right": "1",
            "right_type": "literal",
        }
    ]
    with pytest.raises(ConfigValidationError) as exc_info:
        JsonConfigReader().read(_write(tmp_path, data))
    assert "unqualified target column" in exc_info.value.message


def test_post_filter_rejects_deriv_in_expression(tmp_path: Path) -> None:
    data = _sample()
    bp = _direct_blueprint(data)
    bp["post_filters"] = [
        {"type": "expression", "value": "deriv.line_amount > 0"}
    ]
    with pytest.raises(ConfigValidationError) as exc_info:
        JsonConfigReader().read(_write(tmp_path, data))
    assert "deriv.*" in exc_info.value.message


def test_post_filter_rejects_physical_alias_column_in_expression(tmp_path: Path) -> None:
    data = _sample()
    bp = _direct_blueprint(data)
    bp["post_filters"] = [
        {"type": "expression", "value": "emp__id == '1'"}
    ]
    with pytest.raises(ConfigValidationError) as exc_info:
        JsonConfigReader().read(_write(tmp_path, data))
    assert "physical source names" in exc_info.value.message or "alias__" in exc_info.value.message


def test_post_filter_rejects_unknown_target_column(tmp_path: Path) -> None:
    data = _sample()
    bp = _direct_blueprint(data)
    bp["post_filters"] = [
        {
            "left": "not_mapped",
            "operator": "==",
            "right": "x",
            "right_type": "literal",
        }
    ]
    with pytest.raises(ConfigValidationError) as exc_info:
        JsonConfigReader().read(_write(tmp_path, data))
    assert "Unknown target column" in exc_info.value.message


def test_resolve_column_reference_unqualified_target_name() -> None:
    assert resolve_column_reference("employee_id") == "employee_id"
    assert resolve_column_reference("emp.id") == "emp__id"
    assert resolve_column_reference("deriv.line_amount") == "deriv__line_amount"
