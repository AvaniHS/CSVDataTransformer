"""End-to-end tests for API and CLI using expanded sampleConfig.json (Phase 9.17)."""

from __future__ import annotations

import io
import json
import shutil
import zipfile
from copy import deepcopy
from pathlib import Path

import pandas as pd
import pytest
from starlette.testclient import TestClient

from csv_data_transformer.api.app import create_app
from csv_data_transformer.cli import main as cli_main
from tests.support.csv_compare import assert_outputs_match_expected

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SAMPLE_CONFIG = PROJECT_ROOT / "sampleConfig.json"
INPUT_DIR = PROJECT_ROOT / "data" / "input"
EXPECTED_DIR = PROJECT_ROOT / "data" / "expected"

SAMPLE_OUTPUT_FILES = [
    "employees_export.csv",
    "employees_with_department.csv",
    "employees_enriched.csv",
    "employees_active.csv",
    "employees_directory.csv",
]

SAMPLE_UPLOAD_FILES = ("employees.csv", "departments.csv", "locations.csv")


def _prepare_cli_workspace(tmp_path: Path, config: dict) -> Path:
    input_dir = tmp_path / "input"
    output_dir = tmp_path / "output"
    input_dir.mkdir()
    output_dir.mkdir()

    for file_name in SAMPLE_UPLOAD_FILES:
        shutil.copy(INPUT_DIR / file_name, input_dir / file_name)

    workspace_config = deepcopy(config)
    connection = workspace_config["connections"]["local_file_system"]
    connection["base_path"] = str(input_dir)
    connection["target_path"] = str(output_dir)

    config_path = tmp_path / "config.json"
    config_path.write_text(json.dumps(workspace_config), encoding="utf-8")
    return config_path


def _sample_multipart(config_bytes: bytes) -> list[tuple[str, tuple[str, bytes, str]]]:
    files: list[tuple[str, tuple[str, bytes, str]]] = [
        ("config", ("config.json", config_bytes, "application/json")),
    ]
    for file_name in SAMPLE_UPLOAD_FILES:
        files.append(
            ("files", (file_name, (INPUT_DIR / file_name).read_bytes(), "text/csv"))
        )
    return files


@pytest.fixture
def api_client() -> TestClient:
    app = create_app()
    with TestClient(app) as client:
        yield client


def test_cli_validate_expanded_sample_config(tmp_path: Path) -> None:
    config = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    config_path = _prepare_cli_workspace(tmp_path, config)

    exit_code = cli_main(["validate", "--config", str(config_path)])
    assert exit_code == 0


def test_cli_run_expanded_sample_matches_expected(tmp_path: Path) -> None:
    """Phase 9.17 — CLI run of all five blueprints matches data/expected goldens."""
    config = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    config_path = _prepare_cli_workspace(tmp_path, config)
    output_dir = tmp_path / "output"

    exit_code = cli_main(["run", "--config", str(config_path)])
    assert exit_code == 0

    assert_outputs_match_expected(output_dir, EXPECTED_DIR, SAMPLE_OUTPUT_FILES)


def test_cli_run_first_blueprint(tmp_path: Path) -> None:
    config = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    config["blueprints"] = [config["blueprints"][0]]
    config_path = _prepare_cli_workspace(tmp_path, config)
    output_dir = tmp_path / "output"

    exit_code = cli_main(["run", "--config", str(config_path)])
    assert exit_code == 0

    output_file = output_dir / "employees_export.csv"
    assert output_file.exists()
    assert len(pd.read_csv(output_file)) == 4


def test_cli_dry_run_skips_target_writes(tmp_path: Path) -> None:
    config = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    config["blueprints"] = [config["blueprints"][0]]
    config_path = _prepare_cli_workspace(tmp_path, config)
    output_file = tmp_path / "output" / "employees_export.csv"

    exit_code = cli_main(["run", "--config", str(config_path), "--dry-run"])
    assert exit_code == 0
    assert not output_file.exists()


def test_api_validate_expanded_sample(api_client: TestClient) -> None:
    config = SAMPLE_CONFIG.read_bytes()
    response = api_client.post("/api/v1/validate", files=_sample_multipart(config))

    assert response.status_code == 200
    body = response.json()
    assert body["valid"] is True
    assert body["blueprint_count"] == 5
    assert set(body["required_files"]) == set(SAMPLE_UPLOAD_FILES)
    assert set(body["output_files"]) == set(SAMPLE_OUTPUT_FILES)


def test_api_transform_expanded_sample_returns_zip_matching_expected(
    api_client: TestClient,
    tmp_path: Path,
) -> None:
    """Phase 9.17 — 5 blueprints → ZIP; members match data/expected."""
    response = api_client.post(
        "/api/v1/transform",
        files=_sample_multipart(SAMPLE_CONFIG.read_bytes()),
    )
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/zip"
    assert response.content.startswith(b"PK")
    assert "transformed_outputs.zip" in response.headers.get(
        "content-disposition", ""
    )

    extract_dir = tmp_path / "api_zip"
    extract_dir.mkdir()
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        names = set(archive.namelist())
        assert names == set(SAMPLE_OUTPUT_FILES)
        archive.extractall(extract_dir)

    assert_outputs_match_expected(extract_dir, EXPECTED_DIR, SAMPLE_OUTPUT_FILES)


def test_api_full_sample_config_matches_cli_row_counts(
    api_client: TestClient,
    tmp_path: Path,
) -> None:
    config = json.loads(SAMPLE_CONFIG.read_text(encoding="utf-8"))
    config_path = _prepare_cli_workspace(tmp_path, config)

    cli_exit = cli_main(["run", "--config", str(config_path)])
    assert cli_exit == 0

    response = api_client.post(
        "/api/v1/transform",
        files=_sample_multipart(config_path.read_bytes()),
    )
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/zip"

    assert len(pd.read_csv(tmp_path / "output" / "employees_export.csv")) == 4
    assert len(pd.read_csv(tmp_path / "output" / "employees_with_department.csv")) == 4
    assert len(pd.read_csv(tmp_path / "output" / "employees_enriched.csv")) == 3
    assert len(pd.read_csv(tmp_path / "output" / "employees_active.csv")) == 2
    assert len(pd.read_csv(tmp_path / "output" / "employees_directory.csv")) == 4
