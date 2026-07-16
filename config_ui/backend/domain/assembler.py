"""Assemble engine config.json from a FE workspace snapshot."""

from __future__ import annotations

import re
from typing import Any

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

    joins_out = []
    for join in blueprint.get("joins") or []:
        file = source_by_id.get(join.get("sourceFileId"))
        joins_out.append(
            {
                "join_type": join.get("joinType") or "LEFT",
                "connection_ref": LOCAL_FILE_CONNECTION_REF,
                "file_name": (file or {}).get("fileName") or "",
                "alias": (join.get("alias") or "").strip(),
                "conditions": _adapt_filter_nodes(join.get("conditions") or []),
                "pre_filters": _adapt_filter_nodes(join.get("preFilters") or []),
            }
        )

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
        "blueprint_id": blueprint.get("blueprintId")
        or blueprint.get("id")
        or "bp_unknown",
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
        "pre_filters": _adapt_filter_nodes(blueprint.get("rootPreFilters") or []),
        "derivations": derivations,
        # Engine order: mappings before post_filters
        "mappings": mappings,
        "post_filters": _adapt_post_filter_nodes(blueprint.get("postFilters") or []),
    }
    # Provisional field (§10.2 item 4) — omit when empty so G0 still passes.
    if pre_join_derivations:
        # Insert after pre_filters for readable JSON order.
        ordered: dict[str, Any] = {}
        for key, value in result.items():
            ordered[key] = value
            if key == "pre_filters":
                ordered["pre_join_derivations"] = pre_join_derivations
        return ordered
    return result


def _adapt_filter_nodes(nodes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [_adapt_filter_node(node) for node in nodes]


def _adapt_post_filter_nodes(nodes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Sample-compatible post_filters: expression + unqualified target names (step 42)."""
    adapted: list[dict[str, Any]] = []
    for node in nodes:
        value = _filter_node_to_expression(node)
        if value:
            adapted.append({"type": "expression", "value": value})
    return adapted


def _filter_node_to_expression(node: dict[str, Any]) -> str | None:
    kind = node.get("kind")
    if kind == "expression" or node.get("type") == "expression":
        value = str(node.get("value") or "").strip()
        return value or None

    if kind == "group" or ("logic" in node and "conditions" in node):
        parts = [
            part
            for part in (
                _filter_node_to_expression(child)
                for child in (node.get("conditions") or [])
            )
            if part
        ]
        if not parts:
            return None
        if len(parts) == 1:
            return parts[0]
        joiner = " or " if (node.get("logic") or "AND") == "OR" else " and "
        return joiner.join(f"({part})" for part in parts)

    return _predicate_to_expression(node)


def _predicate_to_expression(node: dict[str, Any]) -> str | None:
    left = str(node.get("left") or "").strip()
    if not left:
        return None

    operator = str(node.get("operator") or "==")
    if operator in NULL_FILTER_OPERATORS:
        return f"{left}.isna()" if operator == "IS_NULL" else f"{left}.notna()"

    right_raw = node.get("right")
    right_type = node.get("rightType") or node.get("right_type") or "literal"

    if operator in {"IN", "NOT_IN"}:
        if right_type == "literal":
            items = _parse_literal_list(str(right_raw or ""))
            formatted = [_format_expression_literal(item) for item in items]
        elif isinstance(right_raw, list):
            formatted = [_format_expression_literal(str(item)) for item in right_raw]
        else:
            formatted = [str(right_raw or "").strip()]
        formatted = [item for item in formatted if item]
        if not formatted:
            return None
        list_expr = "[" + ", ".join(formatted) + "]"
        return f"{left} in {list_expr}" if operator == "IN" else f"{left} not in {list_expr}"

    right_text = str(right_raw or "").strip()
    if not right_text:
        return None

    if operator == "LIKE":
        pattern = (
            _format_expression_literal(right_text)
            if right_type == "literal"
            else right_text
        )
        return f"{left}.str.contains({pattern}, regex=True, na=False)"

    if operator == "NOT_LIKE":
        pattern = (
            _format_expression_literal(right_text)
            if right_type == "literal"
            else right_text
        )
        return f"~{left}.str.contains({pattern}, regex=True, na=False)"

    right_expr = (
        right_text if right_type == "column" else _format_expression_literal(right_text)
    )
    return f"{left} {operator} {right_expr}"


def _format_expression_literal(raw: str) -> str:
    trimmed = raw.strip()
    if not trimmed:
        return "''"
    if (trimmed.startswith("'") and trimmed.endswith("'")) or (
        trimmed.startswith('"') and trimmed.endswith('"')
    ):
        return trimmed
    if trimmed.lower() in {"true", "false"}:
        return trimmed.lower()
    if re.fullmatch(r"-?\d+(\.\d+)?", trimmed):
        return trimmed
    escaped = trimmed.replace("\\", "\\\\").replace("'", "\\'")
    return f"'{escaped}'"


def _adapt_filter_node(node: dict[str, Any]) -> dict[str, Any]:
    kind = node.get("kind")
    if kind == "expression":
        return {"type": "expression", "value": node.get("value") or ""}
    if kind == "group":
        return {
            "logic": node.get("logic") or "AND",
            "conditions": _adapt_filter_nodes(node.get("conditions") or []),
        }

    operator = node.get("operator") or "EQ"
    if operator in NULL_FILTER_OPERATORS:
        return {"left": node.get("left") or "", "operator": operator}

    right = node.get("right")
    right_type = node.get("rightType") or "column"
    if right_type == "literal" and operator in {"IN", "NOT_IN"}:
        right = _parse_literal_list(str(right or ""))

    return {
        "left": node.get("left") or "",
        "operator": operator,
        "right": right,
        "right_type": right_type,
    }


def _adapt_pre_join_key(key: dict[str, Any]) -> dict[str, Any] | None:
    """Provisional pre_join_derivations[] item — derivation-shaped (§5.3.4 / §10.2)."""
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

    if operation == "REGEXP_REPLACE" and mode == "visual":
        source = (args[0] if args else "").strip()
        if not source:
            return None
        row: dict[str, Any] = {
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
        expression = (derivation.get("advancedExpression") or "").strip()
    else:
        expression = (_visual_to_expression(operation, args) or "").strip()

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
    elif source_type_ui == "CONSTANT":
        source_type = "EXPRESSION"
        source_value = _quote_constant(source_value)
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


def _parse_literal_list(value: str) -> list[str]:
    return [part.strip() for part in value.split(",") if part.strip()]
