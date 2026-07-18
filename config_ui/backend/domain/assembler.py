"""Assemble engine config.json from a FE workspace snapshot."""

from __future__ import annotations

import json
import re
from typing import Any

from backend.domain.filter_dialect import (
    FilterDialectScope,
    assert_engine_filter_dialect,
)
from backend.exceptions import ConfigBuildError

LOCAL_FILE_CONNECTION_REF = "local_file_system"
LOCAL_FILE_CONNECTION_TYPE = "LOCAL_FILE_DIRECTORY"
NULL_FILTER_OPERATORS = {"IS_NULL", "IS_NOT_NULL"}
_QUALIFIED_COLUMN = re.compile(r"^[a-zA-Z_][\w]*\.[a-zA-Z_][\w]*$")


def assemble_engine_config(
    workspace: dict[str, Any],
    *,
    base_path: str = "./data/input/",
    target_path: str = "./data/output/",
) -> dict[str, Any]:
    """Compile camelCase FE workspace → engine JSON (mirrors FE adapter)."""
    if not workspace:
        raise ConfigBuildError("Workspace is empty — nothing to export")

    metadata = workspace.get("metadata") or {}
    blueprints = list(workspace.get("blueprints") or [])
    source_files = list(workspace.get("sourceFiles") or [])

    if not blueprints:
        raise ConfigBuildError("At least one blueprint is required")

    source_by_id = {sf.get("id"): sf for sf in source_files}

    sorted_bps = sorted(
        blueprints,
        key=lambda bp: int(bp.get("sequenceOrder") or 0),
    )

    return {
        "$schema": "./schema/config.schema.json",
        "migration_id": metadata.get("migrationId")
        or metadata.get("migration_id")
        or "mig_new_config",
        "client_id": metadata.get("clientId")
        or metadata.get("client_id")
        or "client_demo",
        "version": metadata.get("version") or "1.0.0",
        "connections": {
            LOCAL_FILE_CONNECTION_REF: {
                "type": LOCAL_FILE_CONNECTION_TYPE,
                "base_path": base_path,
                "target_path": target_path,
                "file_options": {
                    "format": "CSV",
                    "encoding": "utf-8",
                    "delimiter": ",",
                    "quote_char": '"',
                    "header_row": True,
                    "max_file_size_mb": 100,
                },
            }
        },
        "blueprints": [
            _adapt_blueprint(bp, source_by_id) for bp in sorted_bps
        ],
    }


def _adapt_blueprint(
    blueprint: dict[str, Any],
    source_by_id: dict[str, Any],
) -> dict[str, Any]:
    sources = blueprint.get("sources") or {}
    root_id = sources.get("rootSourceFileId")
    root_file = source_by_id.get(root_id) if root_id else None

    blueprint_id = str(
        blueprint.get("blueprintId") or blueprint.get("id") or "bp_unknown"
    )

    joins_out = []
    for join in blueprint.get("joins") or []:
        file = source_by_id.get(join.get("sourceFileId"))
        join_row: dict[str, Any] = {
            "join_type": join.get("joinType") or "LEFT",
            "connection_ref": LOCAL_FILE_CONNECTION_REF,
            "file_name": (file or {}).get("fileName") or "",
            "alias": (join.get("alias") or "").strip(),
            "conditions": _adapt_filter_nodes(
                join.get("conditions") or [],
                scope="join",
                field_prefix="sources.joins.conditions",
                blueprint_id=blueprint_id,
            ),
        }
        join_pre_filters = _adapt_filter_nodes(
            join.get("preFilters") or [],
            scope="join",
            field_prefix="sources.joins.pre_filters",
            blueprint_id=blueprint_id,
        )
        # Sample-shaped: omit empty join pre_filters (step 64).
        if join_pre_filters:
            join_row["pre_filters"] = join_pre_filters
        joins_out.append(join_row)

    derivations = [
        d
        for d in (
            _adapt_derivation(item) for item in (blueprint.get("derivations") or [])
        )
        if d is not None
    ]
    pre_join_derivations = [
        d
        for d in (
            _adapt_pre_join_key(item)
            for item in (blueprint.get("preJoinKeys") or [])
        )
        if d is not None
    ]
    mappings = [
        m
        for m in (
            _adapt_mapping(item) for item in (blueprint.get("mappings") or [])
        )
        if m is not None
    ]

    result: dict[str, Any] = {
        "sequence_order": int(blueprint.get("sequenceOrder") or 0),
        "blueprint_id": blueprint_id,
        "comment": blueprint.get("label") or "",
        "target": {
            "connection_ref": LOCAL_FILE_CONNECTION_REF,
            "file_name": (
                (blueprint.get("target") or {}).get("fileName") or ""
            ).strip()
            or "output.csv",
        },
        "sources": {
            "root_table": {
                "connection_ref": LOCAL_FILE_CONNECTION_REF,
                "file_name": (root_file or {}).get("fileName") or "",
                "alias": (sources.get("rootAlias") or "root").strip() or "root",
            },
            "joins": joins_out,
        },
        "pre_filters": _adapt_filter_nodes(
            blueprint.get("rootPreFilters") or [],
            scope="pre",
            field_prefix="pre_filters",
            blueprint_id=blueprint_id,
        ),
        "derivations": derivations,
        # Engine order: mappings before post_filters
        "mappings": mappings,
        # Dual-form post_filters (step 58) + frozen dialect (step 59).
        "post_filters": _adapt_filter_nodes(
            blueprint.get("postFilters") or [],
            scope="post",
            field_prefix="post_filters",
            blueprint_id=blueprint_id,
        ),
    }
    # Official contract (§5.3.4 / Phase 9.21) — omit empty array so exports stay sample-shaped.
    if pre_join_derivations:
        ordered: dict[str, Any] = {}
        for key, value in result.items():
            ordered[key] = value
            if key == "pre_filters":
                ordered["pre_join_derivations"] = pre_join_derivations
        return ordered
    return result


def _adapt_filter_nodes(
    nodes: list[dict[str, Any]],
    *,
    scope: FilterDialectScope,
    field_prefix: str,
    blueprint_id: str | None = None,
) -> list[dict[str, Any]]:
    adapted = [_adapt_filter_node(node) for node in nodes]
    assert_engine_filter_dialect(
        adapted,
        scope=scope,
        field_prefix=field_prefix,
        blueprint_id=blueprint_id,
    )
    return adapted


def _adapt_filter_node(node: dict[str, Any]) -> dict[str, Any]:
    kind = node.get("kind")
    if kind == "expression":
        return {"type": "expression", "value": node.get("value") or ""}
    if kind == "group":
        return {
            "logic": node.get("logic") or "AND",
            "conditions": [
                _adapt_filter_node(child)
                for child in (node.get("conditions") or [])
            ],
        }

    operator = node.get("operator") or "EQ"
    if operator in NULL_FILTER_OPERATORS:
        return {"left": node.get("left") or "", "operator": operator}

    right = node.get("right")
    right_type = node.get("rightType") or "column"
    if right_type == "literal":
        if operator in {"IN", "NOT_IN"}:
            right = _parse_literal_list(str(right or ""))
        elif isinstance(right, str):
            right = _parse_literal(right)

    return {
        "left": node.get("left") or "",
        "operator": operator,
        "right": right,
        "right_type": right_type,
    }


def _adapt_pre_join_key(key: dict[str, Any]) -> dict[str, Any] | None:
    """Adapt pre_join_derivations[] item — derivation-shaped (§5.3.4 / §2.3.5)."""
    as_derivation = {
        **key,
        "variableName": (key.get("outputName") or key.get("variableName") or "").strip(),
    }
    return _adapt_derivation(as_derivation)


def _adapt_derivation(derivation: dict[str, Any]) -> dict[str, Any] | None:
    variable_name = (derivation.get("variableName") or "").strip()
    if not variable_name:
        return None

    comment = (derivation.get("comment") or "").strip() or None
    operation = derivation.get("operation")
    mode = derivation.get("mode")
    args = list(derivation.get("args") or [])
    native_case = derivation.get("nativeCase")

    if isinstance(native_case, dict) and native_case.get("branches"):
        branches = _adapt_case_branches(native_case.get("branches") or [])
        if not branches:
            return None
        row: dict[str, Any] = {
            "variable_name": variable_name,
            "transform_type": "CASE",
            "branches": branches,
            "else": native_case.get("elseValue", native_case.get("else")),
        }
        if comment:
            row["comment"] = comment
        return row

    if operation == "REGEXP_REPLACE" and mode == "visual":
        source = (args[0] if args else "").strip()
        if not source:
            return None
        row = {
            "variable_name": variable_name,
            "transform_type": "REGEXP_REPLACE",
            "source": source,
            "pattern": derivation.get("pattern") or "",
            "replacement": derivation.get("replacement") or "",
        }
        if comment:
            row["comment"] = comment
        return row

    if mode == "advanced":
        expression = _normalize_expression_whitespace(
            derivation.get("advancedExpression") or "",
        )
    else:
        expression = _normalize_expression_whitespace(
            _visual_to_expression(operation, args) or "",
        )

    if not expression:
        return None

    row = {
        "variable_name": variable_name,
        "transform_type": "EXPRESSION",
        "expression": expression,
    }
    if comment:
        row["comment"] = comment
    return row


def _adapt_case_branches(
    branches: list[Any],
    *,
    field_prefix: str = "derivations.CASE.branches",
    blueprint_id: str | None = None,
) -> list[dict[str, Any]]:
    adapted: list[dict[str, Any]] = []
    for index, branch in enumerate(branches):
        if not isinstance(branch, dict):
            continue
        when_node = branch.get("when")
        if not isinstance(when_node, dict):
            continue
        when = _adapt_filter_node(when_node)
        if when.get("type") == "expression":
            continue
        assert_engine_filter_dialect(
            [when],
            scope="pre",
            field_prefix=f"{field_prefix}[{index}].when",
            blueprint_id=blueprint_id,
        )
        adapted.append({"when": when, "then": branch.get("then")})
    return adapted


def _normalize_expression_whitespace(expression: str) -> str:
    """Collapse newlines/tabs from multi-line editors into single spaces."""
    return " ".join(str(expression).split())


def _visual_to_expression(operation: str | None, args: list[Any]) -> str | None:
    a = (args[0] if len(args) > 0 else "") or ""
    b = (args[1] if len(args) > 1 else "") or ""
    a, b = str(a), str(b)

    def op(value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            return ""
        if _QUALIFIED_COLUMN.match(trimmed) or trimmed.startswith("deriv."):
            return trimmed
        return f"'{trimmed.replace(chr(39), chr(39) + chr(39))}'"

    if operation in {"CONCAT", "ADD"}:
        if not a.strip() or not b.strip():
            return None
        return f"{op(a)} + {op(b)}"
    if operation == "SUBTRACT":
        if not a.strip() or not b.strip():
            return None
        return f"{op(a)} - {op(b)}"
    if operation == "MULTIPLY":
        if not a.strip() or not b.strip():
            return None
        return f"{op(a)} * {op(b)}"
    if operation == "DIVIDE":
        if not a.strip() or not b.strip():
            return None
        return f"{op(a)} / {op(b)}"
    if operation == "UPPERCASE":
        return f"{op(a)}.str.upper()" if a.strip() else None
    if operation == "LOWERCASE":
        return f"{op(a)}.str.lower()" if a.strip() else None
    if operation == "TRIM":
        return f"{op(a)}.str.strip()" if a.strip() else None
    return None


def _adapt_mapping(mapping: dict[str, Any]) -> dict[str, Any] | None:
    target_column = (mapping.get("targetColumn") or "").strip()
    if not target_column:
        return None

    source_type_ui = mapping.get("sourceType") or "DIRECT"
    source_value = (mapping.get("sourceValue") or "").strip()

    if source_type_ui == "DERIVED":
        source_type = "DERIVED"
        source_value = _normalize_derived_mapping_ref(source_value)
        if not source_value:
            raise ConfigBuildError(
                "DERIVED mapping must use deriv.{name} "
                "(letters, numbers, underscore — no spaces). "
                f"Got '{mapping.get('sourceValue') or ''}' for target "
                f"'{target_column}'."
            )
    elif source_type_ui == "CONSTANT":
        source_type = "EXPRESSION"
        source_value = _quote_constant(source_value)
    elif source_type_ui == "EXPRESSION":
        # Advanced formula — emit engine EXPRESSION as-is (step 62).
        source_type = "EXPRESSION"
    else:
        source_type = "DIRECT"

    if not source_value:
        return None

    row: dict[str, Any] = {
        "target_column": target_column,
        "source_type": source_type,
        "source_value": source_value,
        "cast_to": _cast_ui_to_engine(mapping.get("castTo") or "str"),
        "is_nullable": bool(mapping.get("isNullable", True)),
    }

    default_value = (mapping.get("defaultValue") or "").strip()
    if source_type_ui != "CONSTANT" and default_value:
        row["default_value"] = default_value

    return row


_DERIVED_MAPPING_REF = re.compile(r"^deriv\.([a-zA-Z_][\w]*)$")
_DERIVATION_IDENT = re.compile(r"^[a-zA-Z_][\w]*$")


def _normalize_derived_mapping_ref(value: str) -> str | None:
    """Ensure DERIVED source_value is engine-valid ``deriv.name``."""
    trimmed = (value or "").strip()
    if not trimmed:
        return None
    if _DERIVED_MAPPING_REF.match(trimmed):
        return trimmed
    if _DERIVATION_IDENT.match(trimmed):
        return f"deriv.{trimmed}"
    return None


def _cast_ui_to_engine(cast: str) -> str:
    mapping = {
        "int": "int64",
        "float": "float64",
        "bool": "str",
        "str": "str",
    }
    return mapping.get(cast, "str")


def _quote_constant(value: str) -> str:
    trimmed = value.strip()
    if (trimmed.startswith("'") and trimmed.endswith("'")) or (
        trimmed.startswith('"') and trimmed.endswith('"')
    ):
        return trimmed
    escaped = trimmed.replace("\\", "\\\\").replace("'", "\\'")
    return f"'{escaped}'"


def _parse_literal_list(value: str) -> list[Any]:
    """Parse editable IN-list text while preserving scalar literal types."""
    return [
        _parse_literal(part.strip())
        for part in _split_literal_list(value)
        if part.strip()
    ]


def _split_literal_list(value: str) -> list[str]:
    parts: list[str] = []
    current: list[str] = []
    quote: str | None = None
    escaped = False

    for char in value:
        if escaped:
            current.append(char)
            escaped = False
            continue
        if char == "\\" and quote is not None:
            current.append(char)
            escaped = True
            continue
        if char in {"'", '"'}:
            current.append(char)
            quote = char if quote is None else None if quote == char else quote
            continue
        if char == "," and quote is None:
            parts.append("".join(current))
            current = []
            continue
        current.append(char)

    parts.append("".join(current))
    return parts


def _parse_literal(value: str) -> Any:
    if value.startswith('"') and value.endswith('"'):
        try:
            parsed = json.loads(value)
            if isinstance(parsed, str):
                return parsed
        except json.JSONDecodeError:
            # Preserve malformed quoted input for G0 to reject with context.
            pass
    if value.startswith("'") and value.endswith("'"):
        return value[1:-1].replace("\\'", "'").replace("\\\\", "\\")
    if value == "true":
        return True
    if value == "false":
        return False
    if value == "null":
        return None
    if re.fullmatch(r"-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?", value):
        return float(value) if any(char in value for char in ".eE") else int(value)
    return value
