"""Phase 9.12 — engine unit coverage for pre-join → ON, nested post-merge, CASE/LIKE.

Covers the three runtime contracts locked in §9.C / 9.12:
  1. Pre-join CASE key materializes as root-alias column → simple equality ON
  2. Nested join ON post-merge filters (OR + LIKE / NOT_LIKE) with that key present
  3. CASE with LIKE in pre-join and post-join derivations (plus REGEXP_REPLACE)
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd
import pytest

from csv_data_transformer.config.models import (
    CaseBranch,
    CaseDerivation,
    ConditionGroup,
    Predicate,
    RegexpReplaceDerivation,
)
from csv_data_transformer.engine.pandas_engine import PandasExecutionEngine, prefix_dataframe_columns
from csv_data_transformer.io.readers.csv_reader import CsvDataReader

PROJECT_ROOT = Path(__file__).resolve().parents[2]
EMPLOYEES_CSV = PROJECT_ROOT / "data" / "input" / "employees.csv"
DEPARTMENTS_CSV = PROJECT_ROOT / "data" / "input" / "departments.csv"


@pytest.fixture
def engine() -> PandasExecutionEngine:
    return PandasExecutionEngine(blueprint_id="bp_phase9_12")


@pytest.fixture
def employees_df() -> pd.DataFrame:
    return prefix_dataframe_columns(CsvDataReader().read(EMPLOYEES_CSV, {}), "emp")


@pytest.fixture
def departments_df() -> pd.DataFrame:
    return prefix_dataframe_columns(CsvDataReader().read(DEPARTMENTS_CSV, {}), "dept")


def _case_effective_department_id(*, zero_maps_to: int = 10) -> CaseDerivation:
    """Stakeholder CASE-like join key: null/zero → default id."""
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
                then=zero_maps_to,
            )
        ],
        else_value="emp.department_id",
    )


def _equality_on_effective_key() -> Predicate:
    return Predicate(
        left="emp.effective_department_id",
        operator="==",
        right="dept.id",
        right_type="column",
    )


def test_pre_join_key_to_simple_equality_on(
    engine: PandasExecutionEngine,
    employees_df: pd.DataFrame,
    departments_df: pd.DataFrame,
) -> None:
    """Pre-join CASE remaps department_id 0 → 10; join ON is plain col==col only."""
    with_zero = employees_df.copy()
    with_zero.loc[0, "emp__department_id"] = 0

    with_key = engine.apply_pre_join_derivations(
        with_zero,
        [_case_effective_department_id(zero_maps_to=10)],
        root_alias="emp",
    )
    assert with_key.loc[0, "emp__effective_department_id"] == 10
    assert "deriv__effective_department_id" not in with_key.columns

    merged = engine.apply_join(
        with_key,
        departments_df,
        "INNER",
        [_equality_on_effective_key()],
    )
    alice = merged[merged["emp__first_name"] == "Alice"].iloc[0]
    assert alice["dept__name"] == "Engineering"
    assert alice["emp__effective_department_id"] == 10


def test_pre_join_key_with_nested_on_post_merge_like(
    engine: PandasExecutionEngine,
    employees_df: pd.DataFrame,
    departments_df: pd.DataFrame,
) -> None:
    """Merge on pre-join key; nested OR + LIKE / NOT_LIKE applied as post-merge filters."""
    with_key = engine.apply_pre_join_derivations(
        employees_df,
        [_case_effective_department_id()],
        root_alias="emp",
    )
    conditions = [
        _equality_on_effective_key(),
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
    merged = engine.apply_join(with_key, departments_df, "INNER", conditions)
    names = set(merged["dept__name"].tolist())
    assert "Engineering" in names
    assert "Marketing" in names
    assert "Sales" not in names
    # Alice + Dave (dept 0→10 Eng) + Carol (Marketing); Bob/Sales dropped.
    assert len(merged) == 3
    assert set(merged["emp__first_name"].tolist()) == {"Alice", "Carol", "Dave"}


def test_pre_join_case_with_like_when(
    engine: PandasExecutionEngine,
    employees_df: pd.DataFrame,
) -> None:
    """Pre-join CASE `when` may use LIKE — still writes root-alias physical column."""
    result = engine.apply_pre_join_derivations(
        employees_df,
        [
            CaseDerivation(
                variable_name="name_bucket",
                transform_type="CASE",
                branches=[
                    CaseBranch(
                        when=Predicate(
                            left="emp.first_name",
                            operator="LIKE",
                            right="A%",
                            right_type="literal",
                        ),
                        then="A_names",
                    ),
                    CaseBranch(
                        when=Predicate(
                            left="emp.first_name",
                            operator="LIKE",
                            right="B%",
                            right_type="literal",
                        ),
                        then="B_names",
                    ),
                ],
                else_value="other",
            )
        ],
        root_alias="emp",
    )
    by_first = result.set_index("emp__first_name")
    assert by_first.loc["Alice", "emp__name_bucket"] == "A_names"
    assert by_first.loc["Bob", "emp__name_bucket"] == "B_names"
    assert by_first.loc["Carol", "emp__name_bucket"] == "other"
    assert by_first.loc["Dave", "emp__name_bucket"] == "other"
    assert "deriv__name_bucket" not in result.columns


def test_post_join_case_like_and_regexp(
    engine: PandasExecutionEngine,
    employees_df: pd.DataFrame,
    departments_df: pd.DataFrame,
) -> None:
    """After join, post-join CASE (LIKE on joined cols) + REGEXP_REPLACE use deriv__*."""
    with_key = engine.apply_pre_join_derivations(
        employees_df,
        [_case_effective_department_id()],
        root_alias="emp",
    )
    merged = engine.apply_join(
        with_key,
        departments_df,
        "INNER",
        [_equality_on_effective_key()],
    )
    derived = engine.apply_derivations(
        merged,
        [
            CaseDerivation(
                variable_name="dept_kind",
                transform_type="CASE",
                branches=[
                    CaseBranch(
                        when=Predicate(
                            left="dept.name",
                            operator="LIKE",
                            right="%Eng%",
                            right_type="literal",
                        ),
                        then="engineering",
                    ),
                    CaseBranch(
                        when=Predicate(
                            left="dept.name",
                            operator="LIKE",
                            right="%Sales%",
                            right_type="literal",
                        ),
                        then="sales",
                    ),
                ],
                else_value="other",
            ),
            RegexpReplaceDerivation(
                variable_name="email_local",
                transform_type="REGEXP_REPLACE",
                source="emp.email",
                pattern=r"@.*$",
                replacement="",
            ),
        ],
    )
    by_name = derived.set_index("emp__first_name")
    assert by_name.loc["Alice", "deriv__dept_kind"] == "engineering"
    assert by_name.loc["Bob", "deriv__dept_kind"] == "sales"
    assert by_name.loc["Carol", "deriv__dept_kind"] == "other"
    assert by_name.loc["Dave", "deriv__dept_kind"] == "engineering"
    assert by_name.loc["Alice", "deriv__email_local"] == "alice"
    assert by_name.loc["Dave", "deriv__email_local"] == "dave"
    assert "emp__dept_kind" not in derived.columns


def test_full_sequence_prejoin_nested_on_postjoin_case(
    engine: PandasExecutionEngine,
    employees_df: pd.DataFrame,
    departments_df: pd.DataFrame,
) -> None:
    """End-to-end engine path for 9.12: pre-join → nested ON → post-join CASE/LIKE."""
    with_key = engine.apply_pre_join_derivations(
        employees_df,
        [_case_effective_department_id()],
        root_alias="emp",
    )
    merged = engine.apply_join(
        with_key,
        departments_df,
        "INNER",
        [
            _equality_on_effective_key(),
            ConditionGroup(
                logic="AND",
                conditions=[
                    Predicate(left="dept.name", operator="IS_NOT_NULL"),
                    Predicate(
                        left="dept.name",
                        operator="NOT_LIKE",
                        right="%Sales%",
                        right_type="literal",
                    ),
                ],
            ),
        ],
    )
    assert set(merged["dept__name"].tolist()) == {"Engineering", "Marketing"}

    derived = engine.apply_derivations(
        merged,
        [
            CaseDerivation(
                variable_name="is_eng",
                transform_type="CASE",
                branches=[
                    CaseBranch(
                        when=Predicate(
                            left="dept.name",
                            operator="LIKE",
                            right="%Eng%",
                            right_type="literal",
                        ),
                        then="Y",
                    )
                ],
                else_value="N",
            )
        ],
    )
    eng_flags = derived.loc[
        derived["dept__name"] == "Engineering", "deriv__is_eng"
    ].tolist()
    mkt_flags = derived.loc[
        derived["dept__name"] == "Marketing", "deriv__is_eng"
    ].tolist()
    assert eng_flags and all(flag == "Y" for flag in eng_flags)
    assert mkt_flags == ["N"]
