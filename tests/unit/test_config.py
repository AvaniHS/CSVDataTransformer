"""Phase 1 configuration layer tests."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from csv_data_transformer.config.factory import ConfigReaderFactory
from csv_data_transformer.config.g0_validator import collect_output_files, collect_required_source_files
from csv_data_transformer.config.json_reader import JsonConfigReader
from csv_data_transformer.exceptions import ConfigValidationError
from csv_data_transformer.pipeline.validator import validate_config_schema_dict

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SAMPLE_CONFIG = PROJECT_ROOT / "sampleConfig.json"


def test_load_sample_config_success() -> None:
    config = JsonConfigReader().read(SAMPLE_CONFIG)
    assert config.migration_id == "mig_direct_mapping_demo_2026"
    assert len(config.blueprints) == 5
    assert [bp.blueprint_id for bp in config.blueprints] == [
        "bp_direct_one_source_one_target",
        "bp_direct_two_sources_one_target",
        "bp_advanced_multi_source_transforms",
        "bp_split_employees_active",
        "bp_split_employees_directory",
    ]
    assert collect_required_source_files(config) == {
        "employees.csv",
        "departments.csv",
        "locations.csv",
    }
    assert collect_output_files(config) == [
        "employees_export.csv",
        "employees_with_department.csv",
        "employees_enriched.csv",
        "employees_active.csv",
        "employees_directory.csv",
    ]


def test_factory_loads_json_config() -> None:
    reader = ConfigReaderFactory.create(SAMPLE_CONFIG)
    config = reader.read(SAMPLE_CONFIG)
    assert config.blueprints[0].blueprint_id == "bp_direct_one_source_one_target"


def test_invalid_json_file(tmp_path: Path) -> None:
    path = tmp_path / "bad.json"
    path.write_text("{not-json", encoding="utf-8")
    with pytest.raises(ConfigValidationError) as exc_info:
        JsonConfigReader().read(path)
    assert exc_info.value.gate == "G0"
    assert "Invalid JSON" in exc_info.value.message


def test_missing_required_field_fails_schema(tmp_path: Path) -> None:
    data = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    del data["migration_id"]
    path = tmp_path / "config.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    with pytest.raises(ConfigValidationError) as exc_info:
        JsonConfigReader().read(path)
    assert exc_info.value.gate == "G0"
    assert exc_info.value.details


def test_unknown_connection_ref_fails_semantics(tmp_path: Path) -> None:
    data = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    data["blueprints"][0]["sources"]["root_table"]["connection_ref"] = "missing_connection"
    path = tmp_path / "config.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    with pytest.raises(ConfigValidationError) as exc_info:
        JsonConfigReader().read(path)
    assert "Unknown connection_ref" in exc_info.value.message


def test_duplicate_blueprint_id_fails_semantics(tmp_path: Path) -> None:
    data = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    data["blueprints"][1]["blueprint_id"] = data["blueprints"][0]["blueprint_id"]
    path = tmp_path / "config.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    with pytest.raises(ConfigValidationError) as exc_info:
        JsonConfigReader().read(path)
    assert "Duplicate blueprint_id" in exc_info.value.message


def test_duplicate_alias_fails_semantics(tmp_path: Path) -> None:
    data = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    data["blueprints"][1]["sources"]["joins"][0]["alias"] = "emp"
    path = tmp_path / "config.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    with pytest.raises(ConfigValidationError) as exc_info:
        JsonConfigReader().read(path)
    assert "Duplicate alias" in exc_info.value.message


def test_empty_mappings_fails_semantics(tmp_path: Path) -> None:
    data = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    data["blueprints"][0]["mappings"] = []
    path = tmp_path / "config.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    with pytest.raises(ConfigValidationError) as exc_info:
        JsonConfigReader().read(path)
    assert "mapping" in exc_info.value.message.lower()


def test_invalid_operator_in_join_fails_semantics(tmp_path: Path) -> None:
    data = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    data["blueprints"][1]["sources"]["joins"][0]["conditions"][0]["operator"] = "BETWEEN"
    path = tmp_path / "config.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    with pytest.raises(ConfigValidationError) as exc_info:
        JsonConfigReader().read(path)
    assert "Unsupported operator" in exc_info.value.message


def test_validate_config_schema_dict_rejects_non_object() -> None:
    with pytest.raises(ConfigValidationError):
        validate_config_schema_dict([])


def test_schema_accepts_pre_join_derivations() -> None:
    """Phase 9.6 — blueprint.pre_join_derivations reuses derivation $defs."""
    data = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    data["blueprints"][0]["pre_join_derivations"] = [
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
            "variable_name": "dept_key_doubled",
            "transform_type": "EXPRESSION",
            "expression": "emp.department_id * 2",
        },
        {
            "variable_name": "phone_digits",
            "transform_type": "REGEXP_REPLACE",
            "source": "emp.email",
            "pattern": "[^0-9]",
            "replacement": "",
        },
    ]
    validate_config_schema_dict(data)


def test_schema_rejects_expression_filter_in_pre_join_derivations() -> None:
    data = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    data["blueprints"][0]["pre_join_derivations"] = [
        {"type": "expression", "value": "emp__id > 0"},
    ]
    with pytest.raises(ConfigValidationError) as exc_info:
        validate_config_schema_dict(data)
    assert exc_info.value.gate == "G0"


def test_load_config_with_empty_pre_join_derivations(tmp_path: Path) -> None:
    data = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    data["blueprints"][0]["pre_join_derivations"] = []
    path = tmp_path / "config.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    config = JsonConfigReader().read(path)
    assert config.blueprints[0].pre_join_derivations == []


def test_join_pre_filters_accept_valid_alias(tmp_path: Path) -> None:
    data = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    data["blueprints"] = [data["blueprints"][1]]
    data["blueprints"][0]["sources"]["joins"][0]["pre_filters"] = [
        {
            "left": "dept.id",
            "operator": "==",
            "right": 20,
            "right_type": "literal",
        }
    ]
    path = tmp_path / "config.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    config = JsonConfigReader().read(path)
    assert config.blueprints[0].sources.joins[0].pre_filters[0].left == "dept.id"


def test_join_pre_filters_reject_root_alias_reference(tmp_path: Path) -> None:
    data = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    data["blueprints"] = [data["blueprints"][1]]
    data["blueprints"][0]["sources"]["joins"][0]["pre_filters"] = [
        {
            "left": "emp.department_id",
            "operator": "==",
            "right": 20,
            "right_type": "literal",
        }
    ]
    path = tmp_path / "config.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    with pytest.raises(ConfigValidationError) as exc_info:
        JsonConfigReader().read(path)
    assert "emp.department_id" in exc_info.value.message
