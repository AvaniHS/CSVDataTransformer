"""Frozen filter expression dialect (step 59 / §10.2 item 3).

Config JSON must use sample-shaped references:
- Pre-filters / join ON / join pre-filters: ``alias.column``
- Post-filters: bare ``target_column``
- Never physical engine names: ``alias__column``

The engine may translate ``alias.column`` → ``alias__column`` at runtime;
Config UI must not emit that physical form in downloaded JSON.
"""

from __future__ import annotations

import re
from typing import Any, Literal

from backend.exceptions import ConfigBuildError

FilterDialectScope = Literal["pre", "join", "post"]

_PHYSICAL_COLUMN_REF = re.compile(r"\b[A-Za-z_][\w]*__[A-Za-z_][\w]*\b")
_QUALIFIED_COLUMN_REF = re.compile(r"\b[A-Za-z_][\w]*\.[A-Za-z_][\w]*\b")


def contains_physical_column_ref(text: str) -> bool:
    return bool(_PHYSICAL_COLUMN_REF.search(text or ""))


def contains_qualified_column_ref(text: str) -> bool:
    return bool(_QUALIFIED_COLUMN_REF.search(text or ""))


def assert_sample_filter_reference(
    text: str,
    *,
    scope: FilterDialectScope,
    field: str,
    blueprint_id: str | None = None,
) -> None:
    trimmed = (text or "").strip()
    if not trimmed:
        return

    if contains_physical_column_ref(trimmed):
        expected = "bare target_column" if scope == "post" else "alias.column"
        raise ConfigBuildError(
            f"{field}: filter dialect forbids physical column refs "
            f"(alias__column); use {expected}",
            blueprint_id=blueprint_id,
            details=[{"path": field, "message": "physical alias__column forbidden"}],
        )

    if scope == "post" and contains_qualified_column_ref(trimmed):
        raise ConfigBuildError(
            f"{field}: post-filter dialect requires bare target column names "
            "(not alias.column)",
            blueprint_id=blueprint_id,
            details=[
                {
                    "path": field,
                    "message": "qualified alias.column forbidden in post_filters",
                }
            ],
        )


def assert_engine_filter_dialect(
    nodes: list[Any],
    *,
    scope: FilterDialectScope,
    field_prefix: str,
    blueprint_id: str | None = None,
) -> None:
    """Walk adapted or wizard filter nodes and enforce the frozen dialect."""
    for index, node in enumerate(nodes or []):
        if not isinstance(node, dict):
            continue
        path = f"{field_prefix}[{index}]"
        _assert_node(node, scope=scope, field=path, blueprint_id=blueprint_id)


def _assert_node(
    node: dict[str, Any],
    *,
    scope: FilterDialectScope,
    field: str,
    blueprint_id: str | None,
) -> None:
    kind = node.get("kind")
    if kind == "expression" or node.get("type") == "expression":
        assert_sample_filter_reference(
            str(node.get("value") or ""),
            scope=scope,
            field=f"{field}.value",
            blueprint_id=blueprint_id,
        )
        return

    if kind == "group" or ("logic" in node and "conditions" in node):
        children = list(node.get("conditions") or [])
        assert_engine_filter_dialect(
            children,
            scope=scope,
            field_prefix=f"{field}.conditions",
            blueprint_id=blueprint_id,
        )
        return

    assert_sample_filter_reference(
        str(node.get("left") or ""),
        scope=scope,
        field=f"{field}.left",
        blueprint_id=blueprint_id,
    )
    right_type = node.get("rightType") or node.get("right_type") or "literal"
    if right_type == "column":
        assert_sample_filter_reference(
            str(node.get("right") or ""),
            scope=scope,
            field=f"{field}.right",
            blueprint_id=blueprint_id,
        )
