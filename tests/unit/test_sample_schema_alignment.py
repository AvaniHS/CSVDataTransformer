"""Phase 9.22 — sample / schema / G0 alignment (no schema drift)."""

from __future__ import annotations

import json
from pathlib import Path

from csv_data_transformer.config.g0_validator import (
    collect_output_files,
    collect_required_source_files,
)
from csv_data_transformer.config.json_reader import JsonConfigReader
from csv_data_transformer.pipeline.validator import validate_config_schema_dict

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SAMPLE_CONFIG = PROJECT_ROOT / "sampleConfig.json"
SCHEMA_PATH = PROJECT_ROOT / "schema" / "config.schema.json"
E2E_CONFIG = PROJECT_ROOT / "tests" / "fixtures" / "e2e" / "config.json"
MANUAL_ADVANCED = PROJECT_ROOT / "samples" / "manual_advanced" / "config.json"


def _blueprint_schema_props() -> set[str]:
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    return set(schema["$defs"]["blueprint"]["properties"].keys())


def test_sample_config_passes_schema_and_g0() -> None:
    sample = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    validate_config_schema_dict(sample)
    config = JsonConfigReader().read(SAMPLE_CONFIG)
    assert len(config.blueprints) == 5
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


def test_sample_blueprint_keys_match_schema_properties() -> None:
    allowed = _blueprint_schema_props()
    assert "pre_join_derivations" in allowed
    sample = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    for blueprint in sample["blueprints"]:
        extra = set(blueprint.keys()) - allowed
        assert not extra, f"{blueprint['blueprint_id']} has undeclared keys: {extra}"


def test_secondary_configs_pass_schema_and_g0() -> None:
    for path in (E2E_CONFIG, MANUAL_ADVANCED):
        data = json.loads(path.read_text(encoding="utf-8"))
        validate_config_schema_dict(data)
