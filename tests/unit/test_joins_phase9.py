"""Phase 9.10 — join merge-key extraction and post-merge filter evaluation."""

from __future__ import annotations

from pathlib import Path

import pandas as pd
import pytest

from csv_data_transformer.config.models import ConditionGroup, Predicate
from csv_data_transformer.engine.joins import (
    assert_merge_key_columns_present,
    extract_merge_key_columns,
    extract_post_merge_conditions,
)
from csv_data_transformer.engine.pandas_engine import PandasExecutionEngine, prefix_dataframe_columns
from csv_data_transformer.exceptions import TransformError
from csv_data_transformer.io.readers.csv_reader import CsvDataReader

PROJECT_ROOT = Path(__file__).resolve().parents[2]
EMPLOYEES_CSV = PROJECT_ROOT / "data" / "input" / "employees.csv"
DEPARTMENTS_CSV = PROJECT_ROOT / "data" / "input" / "departments.csv"


@pytest.fixture
def engine() -> PandasExecutionEngine:
    return PandasExecutionEngine(blueprint_id="bp_join_phase9")


@pytest.fixture
def employees_df() -> pd.DataFrame:
    return prefix_dataframe_columns(CsvDataReader().read(EMPLOYEES_CSV, {}), "emp")


@pytest.fixture
def departments_df() -> pd.DataFrame:
    return prefix_dataframe_columns(CsvDataReader().read(DEPARTMENTS_CSV, {}), "dept")


def test_extract_merge_keys_from_nested_and_group() -> None:
    conditions = [
        ConditionGroup(
            logic="AND",
            conditions=[
                Predicate(
                    left="emp.department_id",
                    operator="==",
                    right="dept.id",
                    right_type="column",
                ),
                Predicate(
                    left="emp.id",
                    operator="==",
                    right="dept.id",
                    right_type="column",
                ),
            ],
        )
    ]
    left_on, right_on = extract_merge_key_columns(conditions)
    assert left_on == ["emp__department_id", "emp__id"]
    assert right_on == ["dept__id", "dept__id"]
    assert extract_post_merge_conditions(conditions) == []


def test_or_group_is_post_merge_only_for_non_keys() -> None:
    conditions = [
        Predicate(
            left="emp.department_id",
            operator="==",
            right="dept.id",
            right_type="column",
        ),
        ConditionGroup(
            logic="OR",
            conditions=[
                Predicate(
                    left="dept.name",
                    operator="LIKE",
                    right="%Eng%",
                    right_type="literal",
                ),
                Predicate(left="dept.name", operator="IS_NOT_NULL"),
            ],
        ),
    ]
    left_on, right_on = extract_merge_key_columns(conditions)
    assert left_on == ["emp__department_id"]
    assert right_on == ["dept__id"]
    post = extract_post_merge_conditions(conditions)
    assert len(post) == 1
    assert isinstance(post[0], ConditionGroup)
    assert post[0].logic == "OR"


def test_no_merge_key_fails_with_error_detail() -> None:
    conditions = [
        Predicate(
            left="dept.name",
            operator="LIKE",
            right="%Eng%",
            right_type="literal",
        )
    ]
    with pytest.raises(TransformError) as exc_info:
        extract_merge_key_columns(conditions)
    assert exc_info.value.gate == "G2"
    assert exc_info.value.phase == "joins"
    assert any(d.message == "no merge keys found" for d in exc_info.value.details)


def test_empty_and_group_fails_during_flatten() -> None:
    conditions = [
        ConditionGroup(logic="AND", conditions=[]),
    ]
    with pytest.raises(TransformError) as exc_info:
        extract_merge_key_columns(conditions)
    assert exc_info.value.phase == "joins"
    assert "empty" in exc_info.value.message.lower() or any(
        "empty" in d.message.lower() for d in exc_info.value.details
    )


def test_missing_merge_key_column_fails_first(
    engine: PandasExecutionEngine,
    employees_df: pd.DataFrame,
    departments_df: pd.DataFrame,
) -> None:
    with pytest.raises(TransformError) as exc_info:
        engine.apply_join(
            employees_df,
            departments_df,
            "LEFT",
            [
                Predicate(
                    left="emp.missing_key",
                    operator="==",
                    right="dept.id",
                    right_type="column",
                )
            ],
        )
    assert exc_info.value.gate == "G2"
    assert exc_info.value.phase == "joins"
    assert exc_info.value.blueprint_id == "bp_join_phase9"
    assert "emp__missing_key" in exc_info.value.message


def test_assert_merge_key_columns_present() -> None:
    left = pd.DataFrame({"emp__department_id": [10]})
    right = pd.DataFrame({"dept__id": [10]})
    assert_merge_key_columns_present(
        left,
        right,
        ["emp__department_id"],
        ["dept__id"],
    )
    with pytest.raises(TransformError) as exc_info:
        assert_merge_key_columns_present(
            left,
            right,
            ["emp__nope"],
            ["dept__id"],
        )
    assert exc_info.value.details[0].field == "left_on"


def test_join_post_merge_like_and_or(
    engine: PandasExecutionEngine,
    employees_df: pd.DataFrame,
    departments_df: pd.DataFrame,
) -> None:
    """Merge on key, then keep Eng OR Marketing via nested OR + LIKE / NOT_LIKE."""
    conditions = [
        Predicate(
            left="emp.department_id",
            operator="==",
            right="dept.id",
            right_type="column",
        ),
        ConditionGroup(
            logic="OR",
            conditions=[
                Predicate(
                    left="dept.name",
                    operator="LIKE",
                    right="%Eng%",
                    right_type="literal",
                ),
                Predicate(
                    left="dept.name",
                    operator="NOT_LIKE",
                    right="%Sales%",
                    right_type="literal",
                ),
            ],
        ),
    ]
    joined = engine.apply_join(employees_df, departments_df, "INNER", conditions)
    names = set(joined["dept__name"].tolist())
    assert "Engineering" in names
    assert "Marketing" in names
    assert "Sales" not in names


def test_join_post_merge_in_and_is_not_null(
    engine: PandasExecutionEngine,
    employees_df: pd.DataFrame,
    departments_df: pd.DataFrame,
) -> None:
    conditions = [
        Predicate(
            left="emp.department_id",
            operator="==",
            right="dept.id",
            right_type="column",
        ),
        ConditionGroup(
            logic="AND",
            conditions=[
                Predicate(
                    left="dept.id",
                    operator="IN",
                    right=[10, 30],
                    right_type="literal",
                ),
                Predicate(left="dept.name", operator="IS_NOT_NULL"),
            ],
        ),
    ]
    joined = engine.apply_join(employees_df, departments_df, "INNER", conditions)
    assert set(joined["dept__id"].tolist()) == {10, 30}
    assert len(joined) == 2


def test_join_post_merge_missing_column_fails(
    engine: PandasExecutionEngine,
    employees_df: pd.DataFrame,
    departments_df: pd.DataFrame,
) -> None:
    with pytest.raises(TransformError) as exc_info:
        engine.apply_join(
            employees_df,
            departments_df,
            "LEFT",
            [
                Predicate(
                    left="emp.department_id",
                    operator="==",
                    right="dept.id",
                    right_type="column",
                ),
                Predicate(
                    left="dept.not_a_column",
                    operator="LIKE",
                    right="%x%",
                    right_type="literal",
                ),
            ],
        )
    assert exc_info.value.phase == "joins"
    assert "not_a_column" in exc_info.value.message or (
        exc_info.value.column and "not_a_column" in exc_info.value.column
    )
