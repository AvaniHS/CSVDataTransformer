"""Phase 9.11 — root nested pre_filters + join pre_filters with pre_join keys present.

Pipeline order under test:
  root pre_filters → pre_join_derivations → join pre_filters → merge
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd
import pytest

from csv_data_transformer.config.models import (
    CaseBranch,
    CaseDerivation,
    ConditionGroup,
    ExpressionFilter,
    Predicate,
)
from csv_data_transformer.engine.pandas_engine import PandasExecutionEngine, prefix_dataframe_columns
from csv_data_transformer.io.readers.csv_reader import CsvDataReader

PROJECT_ROOT = Path(__file__).resolve().parents[2]
EMPLOYEES_CSV = PROJECT_ROOT / "data" / "input" / "employees.csv"
DEPARTMENTS_CSV = PROJECT_ROOT / "data" / "input" / "departments.csv"


@pytest.fixture
def engine() -> PandasExecutionEngine:
    return PandasExecutionEngine(blueprint_id="bp_prefilter_prejoin")


@pytest.fixture
def employees_df() -> pd.DataFrame:
    return prefix_dataframe_columns(CsvDataReader().read(EMPLOYEES_CSV, {}), "emp")


@pytest.fixture
def departments_df() -> pd.DataFrame:
    return prefix_dataframe_columns(CsvDataReader().read(DEPARTMENTS_CSV, {}), "dept")


def _effective_dept_case() -> CaseDerivation:
    return CaseDerivation(
        variable_name="effective_department_id",
        transform_type="CASE",
        branches=[
            CaseBranch(
                when=ConditionGroup(
                    logic="OR",
                    conditions=[
                        Predicate(left="emp.department_id", operator="IS_NULL"),
                        Predicate(
                            left="emp.department_id",
                            operator="==",
                            right=0,
                            right_type="literal",
                        ),
                    ],
                ),
                then=10,
            )
        ],
        else_value="emp.department_id",
    )


def test_root_nested_pre_filter_group_then_pre_join_key(
    engine: PandasExecutionEngine,
    employees_df: pd.DataFrame,
) -> None:
    """Nested root pre_filters run before pre_join keys; keys only on surviving rows."""
    filtered = engine.apply_pre_filters(
        employees_df,
        [
            ConditionGroup(
                logic="AND",
                conditions=[
                    Predicate(left="emp.department_id", operator="IS_NOT_NULL"),
                    ConditionGroup(
                        logic="OR",
                        conditions=[
                            Predicate(
                                left="emp.department_id",
                                operator="==",
                                right=10,
                                right_type="literal",
                            ),
                            Predicate(
                                left="emp.department_id",
                                operator="==",
                                right=20,
                                right_type="literal",
                            ),
                        ],
                    ),
                ],
            )
        ],
    )
    assert len(filtered) == 2
    assert set(filtered["emp__first_name"].tolist()) == {"Alice", "Bob"}

    with_keys = engine.apply_pre_join_derivations(
        filtered,
        [_effective_dept_case()],
        root_alias="emp",
    )
    assert "emp__effective_department_id" in with_keys.columns
    assert len(with_keys) == 2
    assert with_keys.loc[
        with_keys["emp__first_name"] == "Alice", "emp__effective_department_id"
    ].iloc[0] == 10


def test_join_pre_filters_still_scoped_with_pre_join_keys_on_left(
    engine: PandasExecutionEngine,
    employees_df: pd.DataFrame,
    departments_df: pd.DataFrame,
) -> None:
    """Join pre_filters only touch the join table; left may already hold pre-join keys."""
    left = engine.apply_pre_join_derivations(
        employees_df,
        [_effective_dept_case()],
        root_alias="emp",
    )
    right = engine.apply_pre_filters(
        departments_df,
        [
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
                        left="dept.id",
                        operator="IN",
                        right=[20],
                        right_type="literal",
                    ),
                ],
            )
        ],
    )
    assert set(right["dept__id"].tolist()) == {10, 20}

    merged = engine.apply_join(
        left,
        right,
        "LEFT",
        [
            Predicate(
                left="emp.effective_department_id",
                operator="==",
                right="dept.id",
                right_type="column",
            )
        ],
    )
    alice = merged[merged["emp__first_name"] == "Alice"].iloc[0]
    bob = merged[merged["emp__first_name"] == "Bob"].iloc[0]
    carol = merged[merged["emp__first_name"] == "Carol"].iloc[0]
    assert alice["dept__name"] == "Engineering"
    assert bob["dept__name"] == "Sales"
    assert pd.isna(carol["dept__name"])


def test_full_sequence_root_nested_prefilter_prejoin_join_prefilter(
    engine: PandasExecutionEngine,
    employees_df: pd.DataFrame,
    departments_df: pd.DataFrame,
) -> None:
    """End-to-end engine sequence for Phase 9.11 confirmation."""
    root = engine.apply_pre_filters(
        employees_df,
        [
            ExpressionFilter(type="expression", value="emp.department_id != 30"),
            ConditionGroup(
                logic="OR",
                conditions=[
                    Predicate(
                        left="emp.first_name",
                        operator="LIKE",
                        right="A%",
                        right_type="literal",
                    ),
                    Predicate(
                        left="emp.first_name",
                        operator="LIKE",
                        right="B%",
                        right_type="literal",
                    ),
                ],
            ),
        ],
    )
    assert set(root["emp__first_name"].tolist()) == {"Alice", "Bob"}

    left = engine.apply_pre_join_derivations(
        root,
        [_effective_dept_case()],
        root_alias="emp",
    )
    right = engine.apply_pre_filters(
        departments_df,
        [
            Predicate(
                left="dept.id",
                operator="==",
                right=10,
                right_type="literal",
            )
        ],
    )
    merged = engine.apply_join(
        left,
        right,
        "LEFT",
        [
            Predicate(
                left="emp.effective_department_id",
                operator="==",
                right="dept.id",
                right_type="column",
            )
        ],
    )
    assert len(merged) == 2
    alice = merged[merged["emp__first_name"] == "Alice"].iloc[0]
    bob = merged[merged["emp__first_name"] == "Bob"].iloc[0]
    assert alice["dept__name"] == "Engineering"
    assert pd.isna(bob["dept__name"])
