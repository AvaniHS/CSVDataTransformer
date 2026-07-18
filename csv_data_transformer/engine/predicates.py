"""Predicate and condition-group evaluation for filters and joins."""

from __future__ import annotations

from functools import reduce
from operator import and_, or_
from typing import Any

import pandas as pd

from csv_data_transformer.config.models import (
    ConditionGroup,
    ExpressionFilter,
    FilterItem,
    JoinConditionItem,
    Predicate,
)
from csv_data_transformer.engine.column_names import resolve_column_reference, translate_expression
from csv_data_transformer.engine.expression_safety import validate_expression_safety
from csv_data_transformer.engine.operators import evaluate_series_predicate
from csv_data_transformer.exceptions import ErrorDetail, TransformError


def _series_from_reference(df: pd.DataFrame, reference: str) -> pd.Series:
    physical = resolve_column_reference(reference)
    if physical not in df.columns:
        raise TransformError(
            message=f"Column not found for reference '{reference}'",
            gate="G2",
            phase="predicates",
            column=physical,
            details=[ErrorDetail(field="column", message=physical)],
        )
    return df[physical]


def _resolve_right_operand(
    df: pd.DataFrame,
    predicate: Predicate,
) -> Any | pd.Series | None:
    if predicate.right is None:
        return None

    if predicate.right_type == "column":
        if not isinstance(predicate.right, str):
            raise TransformError(
                message="Column right_type requires a string column reference",
                gate="G2",
                phase="predicates",
            )
        return _series_from_reference(df, predicate.right)

    return predicate.right


def evaluate_predicate_on_dataframe(df: pd.DataFrame, predicate: Predicate) -> pd.Series:
    """Evaluate a config predicate against a DataFrame."""
    left = _series_from_reference(df, predicate.left)
    right = _resolve_right_operand(df, predicate)
    return evaluate_series_predicate(left, predicate.operator, right)


def evaluate_condition_group(
    df: pd.DataFrame,
    group: ConditionGroup,
    *,
    phase: str = "predicates",
) -> pd.Series:
    """Evaluate a nested AND/OR condition group."""
    if not group.conditions:
        raise TransformError(
            message=f"Condition group ({group.logic}) must contain at least one condition",
            gate="G2",
            phase=phase,
            details=[ErrorDetail(field="conditions", message="empty conditions array")],
        )
    masks = [
        evaluate_join_condition_item(df, item, phase=phase) for item in group.conditions
    ]
    return _combine_boolean_masks(masks, group.logic)


def evaluate_join_condition_item(
    df: pd.DataFrame,
    item: JoinConditionItem,
    *,
    phase: str = "predicates",
) -> pd.Series:
    """Evaluate a predicate or nested group."""
    if isinstance(item, Predicate):
        try:
            return evaluate_predicate_on_dataframe(df, item)
        except TransformError as exc:
            if exc.phase is None or exc.phase == "predicates":
                exc.phase = phase
            raise
    return evaluate_condition_group(df, item, phase=phase)


def evaluate_join_conditions(df: pd.DataFrame, conditions: list[JoinConditionItem]) -> pd.Series:
    """Evaluate top-level join conditions with implicit AND semantics."""
    if not conditions:
        raise TransformError(
            message="Join conditions must not be empty",
            gate="G2",
            phase="joins",
            details=[ErrorDetail(field="conditions", message="cannot be empty")],
        )
    masks = [
        evaluate_join_condition_item(df, item, phase="joins") for item in conditions
    ]
    return _combine_boolean_masks(masks, "AND")


def _combine_boolean_masks(masks: list[pd.Series], logic: str) -> pd.Series:
    """AND/OR combine masks; treat NA as False (fail-closed for filters/joins)."""
    if not masks:
        raise TransformError(
            message="Cannot combine empty boolean mask list",
            gate="G2",
            phase="predicates",
            details=[ErrorDetail(field="conditions", message="empty mask list")],
        )
    normalized = [mask.fillna(False).astype(bool) for mask in masks]
    combiner = and_ if logic == "AND" else or_
    return reduce(combiner, normalized)


def evaluate_filter_item(df: pd.DataFrame, item: FilterItem) -> pd.Series:
    """Evaluate a filter predicate, group, or expression."""
    if isinstance(item, ExpressionFilter):
        validate_expression_safety(item.value)
        # Pre/join filters author alias.column; post-filters use bare target names
        # (translate leaves unqualified identifiers unchanged).
        physical_value = translate_expression(item.value)
        try:
            mask = df.eval(physical_value, engine="python")
        except Exception as exc:
            raise TransformError(
                message=f"Filter expression evaluation failed: {exc}",
                gate="G2",
                phase="filters",
                expression=item.value,
                details=[
                    ErrorDetail(field="expression", message=item.value),
                    ErrorDetail(field="physical_expression", message=physical_value),
                ],
            ) from exc
        if isinstance(mask, pd.DataFrame):
            raise TransformError(
                message="Filter expression must evaluate to a boolean Series",
                gate="G2",
                phase="filters",
                expression=item.value,
            )
        if not isinstance(mask, pd.Series):
            mask = pd.Series(bool(mask), index=df.index)
        return mask.fillna(False)
    if isinstance(item, Predicate):
        return evaluate_predicate_on_dataframe(df, item)
    return evaluate_condition_group(df, item)


def apply_dataframe_filters(df: pd.DataFrame, filters: list[FilterItem]) -> pd.DataFrame:
    """Apply each filter entry sequentially (implicit AND across entries)."""
    result = df
    for index, item in enumerate(filters):
        mask = evaluate_filter_item(result, item)
        result = result.loc[mask].copy()
        if result.empty and index < len(filters) - 1:
            break
    return result
