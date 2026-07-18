"""Join condition parsing for pandas merge."""

from __future__ import annotations

import pandas as pd

from csv_data_transformer.config.models import ConditionGroup, JoinConditionItem, Predicate
from csv_data_transformer.engine.column_names import resolve_column_reference
from csv_data_transformer.engine.operators import normalize_operator
from csv_data_transformer.exceptions import ConfigValidationError, ErrorDetail, TransformError


def _normalize_join_operator(operator: str) -> str:
    try:
        return normalize_operator(operator)
    except ConfigValidationError as exc:
        raise TransformError(
            message=exc.message,
            gate="G2",
            phase="joins",
            details=[*exc.details, ErrorDetail(field="operator", message=str(operator))],
        ) from exc


def _is_merge_key_predicate(item: JoinConditionItem) -> bool:
    if not isinstance(item, Predicate):
        return False
    operator = _normalize_join_operator(item.operator)
    return operator == "==" and item.right_type == "column" and isinstance(item.right, str)


def _flatten_and_predicates(item: JoinConditionItem) -> list[JoinConditionItem]:
    """Flatten pure-AND trees; leave OR / mixed groups intact as single items."""
    if isinstance(item, Predicate):
        return [item]
    if isinstance(item, ConditionGroup) and item.logic == "AND":
        if not item.conditions:
            raise TransformError(
                message="Join AND group must contain at least one condition",
                gate="G2",
                phase="joins",
                details=[ErrorDetail(field="conditions", message="empty conditions array")],
            )
        flattened: list[JoinConditionItem] = []
        for child in item.conditions:
            flattened.extend(_flatten_and_predicates(child))
        return flattened
    return [item]


def extract_merge_key_columns(
    conditions: list[JoinConditionItem],
) -> tuple[list[str], list[str]]:
    """Extract left_on/right_on column pairs from equality column predicates.

    Equality ``col == col`` predicates nested under pure AND groups are collected.
    OR trees and non-equality predicates are ignored here (see post-merge filters).
    """
    if not conditions:
        raise TransformError(
            message="Join requires at least one condition",
            gate="G2",
            phase="joins",
            details=[ErrorDetail(field="conditions", message="cannot be empty")],
        )

    left_columns: list[str] = []
    right_columns: list[str] = []

    for condition_index, condition in enumerate(conditions):
        for item in _flatten_and_predicates(condition):
            if not _is_merge_key_predicate(item):
                continue
            assert isinstance(item, Predicate) and isinstance(item.right, str)
            try:
                left_columns.append(resolve_column_reference(item.left))
                right_columns.append(resolve_column_reference(item.right))
            except ConfigValidationError as exc:
                raise TransformError(
                    message=(
                        f"Invalid merge-key column reference in "
                        f"conditions[{condition_index}]: {exc.message}"
                    ),
                    gate="G2",
                    phase="joins",
                    details=[
                        *exc.details,
                        ErrorDetail(
                            field=f"conditions[{condition_index}]",
                            message=f"{item.left} == {item.right}",
                        ),
                    ],
                ) from exc

    if not left_columns:
        raise TransformError(
            message=(
                "Join requires at least one equality column condition "
                "(left alias.column == right alias.column with right_type=column)"
            ),
            gate="G2",
            phase="joins",
            details=[ErrorDetail(field="conditions", message="no merge keys found")],
        )

    return left_columns, right_columns


def extract_post_merge_conditions(
    conditions: list[JoinConditionItem],
) -> list[JoinConditionItem]:
    """Return join conditions that are not pure equality merge-key trees.

    Top-level items that are only merge-key equalities (or AND groups of only
    such equalities) are consumed by ``pandas.merge`` and omitted here.
    Nested OR groups, LIKE / IN / null checks, and mixed AND trees are kept
    and evaluated on the merged DataFrame.
    """
    post_merge: list[JoinConditionItem] = []
    for condition in conditions:
        flattened = _flatten_and_predicates(condition)
        if len(flattened) == 1 and _is_merge_key_predicate(flattened[0]):
            continue
        if all(_is_merge_key_predicate(item) for item in flattened):
            continue
        post_merge.append(condition)
    return post_merge


def assert_merge_key_columns_present(
    left: pd.DataFrame,
    right: pd.DataFrame,
    left_on: list[str],
    right_on: list[str],
    *,
    blueprint_id: str | None = None,
) -> None:
    """Fail-first when merge keys are missing from either side."""
    for column in left_on:
        if column not in left.columns:
            raise TransformError(
                message=f"Merge key column not found on left DataFrame: '{column}'",
                gate="G2",
                phase="joins",
                column=column,
                blueprint_id=blueprint_id,
                details=[ErrorDetail(field="left_on", message=column)],
            )
    for column in right_on:
        if column not in right.columns:
            raise TransformError(
                message=f"Merge key column not found on right DataFrame: '{column}'",
                gate="G2",
                phase="joins",
                column=column,
                blueprint_id=blueprint_id,
                details=[ErrorDetail(field="right_on", message=column)],
            )


def pandas_join_how(join_type: str) -> str:
    """Map config join_type to pandas merge how parameter."""
    mapping = {
        "LEFT": "left",
        "INNER": "inner",
        "RIGHT": "right",
        "OUTER": "outer",
    }
    normalized = join_type.upper()
    if normalized not in mapping:
        raise TransformError(
            message=f"Unsupported join type: {join_type}",
            gate="G2",
            phase="joins",
            details=[ErrorDetail(field="join_type", message=str(join_type))],
        )
    return mapping[normalized]
