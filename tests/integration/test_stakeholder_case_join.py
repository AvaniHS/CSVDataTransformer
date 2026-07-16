"""Phase 9.20 — stakeholder CASE-like join via pre_join_derivations (no CASE-on-ON)."""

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


def test_sample_advanced_join_on_has_no_case_or_expression() -> None:
    """Stakeholder rule: join ON is merge-safe col==col (+ nested filters), never CASE/SQL."""
    config = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    advanced = next(
        bp
        for bp in config["blueprints"]
        if bp["blueprint_id"] == "bp_advanced_multi_source_transforms"
    )
    assert advanced["pre_join_derivations"], "pre_join CASE key required"
    assert advanced["pre_join_derivations"][0]["transform_type"] == "CASE"
    assert advanced["pre_join_derivations"][0]["variable_name"] == "effective_department_id"

    for join in advanced["sources"]["joins"]:
        for item in join["conditions"]:
            assert item.get("type") != "expression"
            raw = json.dumps(item)
            assert "CASE" not in raw.upper()
            assert "COALESCE" not in raw.upper()

    dept_join = advanced["sources"]["joins"][0]
    merge_key = dept_join["conditions"][0]
    assert merge_key["left"] == "emp.effective_department_id"
    assert merge_key["operator"] == "=="
    assert merge_key["right"] == "dept.id"
    assert merge_key["right_type"] == "column"


def test_stakeholder_zero_department_maps_via_pre_join_case(
    orchestrator: Orchestrator,
    tmp_path: Path,
) -> None:
    """Dave has department_id=0; CASE → 10; simple ON joins Engineering — not CASE-on-ON."""
    config = _load_config(SAMPLE_CONFIG)
    config["blueprints"] = [
        bp
        for bp in config["blueprints"]
        if bp["blueprint_id"] == "bp_advanced_multi_source_transforms"
    ]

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

    output_df = pd.read_csv(result.blueprint_results[0].output_path)
    by_name = output_df.set_index("employee_name")

    assert "Dave Nguyen" in by_name.index
    assert by_name.loc["Dave Nguyen", "department_name"] == "Engineering"
    assert by_name.loc["Dave Nguyen", "site_city"] == "Seattle"
    assert by_name.loc["Dave Nguyen", "dept_kind"] == "engineering"
    assert by_name.loc["Alice Smith", "department_name"] == "Engineering"
    assert "Bob Jones" not in by_name.index  # Sales dropped by nested ON post-merge
