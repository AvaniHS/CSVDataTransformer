"""Hydrate FE workspace from engine config.json (import)."""

from __future__ import annotations

import json
import re
import uuid
from typing import Any

from backend.domain.mapping_expressions import is_quoted_string_literal
from backend.exceptions import ConfigBuildError

_QUALIFIED = re.compile(r"([a-zA-Z_][\w]*)\.([a-zA-Z_][\w]*)")


def hydrate_workspace_from_config(config: dict[str, Any]) -> dict[str, Any]:
    """
    Engine JSON → camelCase FE workspace snapshot.

    Synthesizes session ``sourceFiles`` / ``targetFiles`` from file refs and
    qualified column names found in the config (uploads are optional after load).
    """
    blueprints_in = list(config.get("blueprints") or [])
    if not blueprints_in:
        raise ConfigBuildError("Config has no blueprints to import")

    # file_name → { id, alias, columns: set }
    source_registry: dict[str, dict[str, Any]] = {}
    target_registry: dict[str, dict[str, Any]] = {}

    def ensure_source(file_name: str, alias: str) -> str:
        if not file_name:
            raise ConfigBuildError(
                "Blueprint references a source with an empty file_name",
            )
        entry = source_registry.get(file_name)
        if entry is None:
            entry = {
                "id": str(uuid.uuid4()),
                "alias": alias or _alias_from_file(file_name),
                "columns": set(),
            }
            source_registry[file_name] = entry
        elif alias and not entry["alias"]:
            entry["alias"] = alias
        return entry["id"]

    sorted_bps = sorted(
        blueprints_in,
        key=lambda bp: int(bp.get("sequence_order") or 0),
    )

    for bp in sorted_bps:
        sources = bp.get("sources") or {}
        root = sources.get("root_table") or {}
        ensure_source(str(root.get("file_name") or ""), str(root.get("alias") or ""))
        for join in sources.get("joins") or []:
            ensure_source(
                str(join.get("file_name") or ""),
                str(join.get("alias") or ""),
            )

    ui_blueprints: list[dict[str, Any]] = []
    for bp in sorted_bps:
        ui_bp = _hydrate_blueprint(bp, source_registry)
        ui_blueprints.append(ui_bp)

        target = bp.get("target") or {}
        target_name = str(target.get("file_name") or "output.csv")
        cols = target_registry.setdefault(
            target_name,
            {"id": str(uuid.uuid4()), "columns": []},
        )
        for col in ui_bp["target"]["columns"]:
            if col["name"] not in cols["columns"]:
                cols["columns"].append(col["name"])

    source_files = [
        {
            "id": entry["id"],
            "fileName": file_name,
            "alias": entry["alias"],
            "connectionRef": "local_file_system",
            "columns": [
                {"name": name, "inferredType": "string"}
                for name in sorted(entry["columns"])
            ],
            "sampleRows": [],
        }
        for file_name, entry in sorted(source_registry.items())
    ]

    target_files = [
        {
            "id": entry["id"],
            "fileName": file_name,
            "connectionRef": "local_file_system",
            "columns": [
                {"name": name, "inferredType": "string"} for name in entry["columns"]
            ],
            "dataRowsStripped": 0,
        }
        for file_name, entry in sorted(target_registry.items())
    ]

    active_id = ui_blueprints[0]["id"] if ui_blueprints else ""

    return {
        "metadata": {
            "migrationId": str(config.get("migration_id") or "mig_imported"),
            "clientId": str(config.get("client_id") or "client_demo"),
            "version": str(config.get("version") or "1.0.0"),
        },
        "activeBlueprintId": active_id,
        "blueprints": ui_blueprints,
        "sourceFiles": source_files,
        "targetFiles": target_files,
    }


def _hydrate_blueprint(
    bp: dict[str, Any],
    source_registry: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    sources = bp.get("sources") or {}
    root = sources.get("root_table") or {}
    root_file = str(root.get("file_name") or "")
    root_alias = str(root.get("alias") or "root")
    root_id = source_registry[root_file]["id"]

    # alias → file_name for this blueprint (for column annotation)
    alias_to_file: dict[str, str] = {root_alias: root_file}

    included: list[str] = [root_id]
    joins_out: list[dict[str, Any]] = []

    for join in sources.get("joins") or []:
        file_name = str(join.get("file_name") or "")
        join_alias = str(join.get("alias") or "")
        source_file_id = source_registry[file_name]["id"]
        if source_file_id not in included:
            included.append(source_file_id)
        if join_alias:
            alias_to_file[join_alias] = file_name

        conditions = _hydrate_filters(join.get("conditions") or [])
        pre_filters = _hydrate_filters(join.get("pre_filters") or [])
        for node in conditions + pre_filters:
            _walk_filter_texts(node, alias_to_file, source_registry)

        joins_out.append(
            {
                "id": str(uuid.uuid4()),
                "joinType": join.get("join_type") or "LEFT",
                "sourceFileId": source_file_id,
                "alias": join_alias,
                "conditions": conditions,
                "preFilters": pre_filters,
            }
        )

    root_pre = _hydrate_filters(bp.get("pre_filters") or [])
    for node in root_pre:
        _walk_filter_texts(node, alias_to_file, source_registry)

    post_filters = _hydrate_filters(bp.get("post_filters") or [])

    mappings = [_hydrate_mapping(m) for m in (bp.get("mappings") or [])]
    for mapping in mappings:
        _note_qualified(
            mapping.get("sourceValue") or "",
            alias_to_file,
            source_registry,
        )

    derivations = [_hydrate_derivation(d) for d in (bp.get("derivations") or [])]
    for derivation in derivations:
        _note_qualified(
            derivation.get("advancedExpression") or "",
            alias_to_file,
            source_registry,
        )
        for arg in derivation.get("args") or []:
            _note_qualified(str(arg), alias_to_file, source_registry)
        _walk_native_case(
            derivation.get("nativeCase"),
            alias_to_file,
            source_registry,
        )

    pre_join_keys = [
        _hydrate_pre_join_key(item)
        for item in (bp.get("pre_join_derivations") or [])
    ]
    for key in pre_join_keys:
        _note_qualified(
            key.get("advancedExpression") or "",
            alias_to_file,
            source_registry,
        )
        for arg in key.get("args") or []:
            _note_qualified(str(arg), alias_to_file, source_registry)
        _walk_native_case(
            key.get("nativeCase"),
            alias_to_file,
            source_registry,
        )

    target_columns = []
    seen_cols: set[str] = set()
    for mapping in mappings:
        name = mapping["targetColumn"]
        if name and name not in seen_cols:
            seen_cols.add(name)
            target_columns.append({"id": str(uuid.uuid4()), "name": name})

    ui_id = str(uuid.uuid4())
    return {
        "id": ui_id,
        "blueprintId": str(bp.get("blueprint_id") or f"bp_{ui_id[:8]}"),
        "label": str(bp.get("comment") or bp.get("blueprint_id") or "Blueprint"),
        "sequenceOrder": int(bp.get("sequence_order") or 0),
        "target": {
            "fileName": str((bp.get("target") or {}).get("file_name") or ""),
            "columns": target_columns,
        },
        "sources": {
            "rootSourceFileId": root_id,
            "rootAlias": root_alias,
            "includedSourceFileIds": included,
        },
        "rootPreFilters": root_pre,
        "pendingSourcePreFilters": {},
        "joins": joins_out,
        "preJoinKeys": pre_join_keys,
        "derivations": derivations,
        "postFilters": post_filters,
        "mappings": mappings,
    }


def _note_qualified(
    text: str,
    alias_to_file: dict[str, str],
    source_registry: dict[str, dict[str, Any]],
) -> None:
    for match in _QUALIFIED.finditer(text or ""):
        alias, column = match.group(1), match.group(2)
        file_name = alias_to_file.get(alias)
        if file_name and file_name in source_registry:
            source_registry[file_name]["columns"].add(column)


def _walk_filter_texts(
    node: dict[str, Any],
    alias_to_file: dict[str, str],
    source_registry: dict[str, dict[str, Any]],
) -> None:
    kind = node.get("kind")
    if kind == "predicate":
        _note_qualified(str(node.get("left") or ""), alias_to_file, source_registry)
        if node.get("rightType") == "column":
            _note_qualified(
                str(node.get("right") or ""),
                alias_to_file,
                source_registry,
            )
    elif kind == "group":
        for child in node.get("conditions") or []:
            _walk_filter_texts(child, alias_to_file, source_registry)
    elif kind == "expression":
        _note_qualified(str(node.get("value") or ""), alias_to_file, source_registry)


def _walk_native_case(
    native_case: dict[str, Any] | None,
    alias_to_file: dict[str, str],
    source_registry: dict[str, dict[str, Any]],
) -> None:
    if not native_case:
        return
    for branch in native_case.get("branches") or []:
        when = branch.get("when")
        if isinstance(when, dict):
            _walk_filter_texts(when, alias_to_file, source_registry)
        then = branch.get("then")
        if isinstance(then, str):
            _note_qualified(then, alias_to_file, source_registry)
    else_value = native_case.get("elseValue")
    if isinstance(else_value, str):
        _note_qualified(else_value, alias_to_file, source_registry)



def _hydrate_filters(nodes: list[Any]) -> list[dict[str, Any]]:
    return [_hydrate_filter_node(node) for node in nodes if isinstance(node, dict)]


def _hydrate_filter_node(node: dict[str, Any]) -> dict[str, Any]:
    if node.get("type") == "expression":
        return {
            "id": str(uuid.uuid4()),
            "kind": "expression",
            "value": str(node.get("value") or ""),
        }
    if "logic" in node and "conditions" in node:
        return {
            "id": str(uuid.uuid4()),
            "kind": "group",
            "logic": node.get("logic") or "AND",
            "conditions": _hydrate_filters(list(node.get("conditions") or [])),
        }

    right = node.get("right", "")
    if isinstance(right, list):
        right = ", ".join(_format_editable_literal(part) for part in right)
    else:
        right = "" if right is None else str(right)

    return {
        "id": str(uuid.uuid4()),
        "kind": "predicate",
        "left": str(node.get("left") or ""),
        "operator": str(node.get("operator") or "=="),
        "right": right,
        "rightType": str(node.get("right_type") or "literal"),
    }


def _format_editable_literal(value: Any) -> str:
    """
    Serialize an imported list item for the filter editor without losing type.

    JSON notation keeps numeric/boolean/null literals distinct from strings,
    which are quoted and decoded by the FE/BE export adapters.
    """
    return json.dumps(value, ensure_ascii=False)


def _hydrate_mapping(mapping: dict[str, Any]) -> dict[str, Any]:
    engine_type = str(mapping.get("source_type") or "DIRECT")
    source_value = str(mapping.get("source_value") or "")

    if engine_type == "DERIVED":
        ui_type = "DERIVED"
    elif engine_type == "EXPRESSION":
        if is_quoted_string_literal(source_value):
            # Guided hard-coded value — unquote for CONSTANT UX.
            ui_type = "CONSTANT"
            source_value = _unquote_constant(source_value)
        else:
            # Formula EXPRESSION — preserve exact engine source_value (step 62).
            ui_type = "EXPRESSION"
    else:
        ui_type = "DIRECT"

    return {
        "id": str(uuid.uuid4()),
        "targetColumn": str(mapping.get("target_column") or ""),
        "sourceType": ui_type,
        "sourceValue": source_value,
        "castTo": _cast_engine_to_ui(str(mapping.get("cast_to") or "str")),
        "isNullable": bool(mapping.get("is_nullable", True)),
        "defaultValue": str(mapping.get("default_value") or ""),
    }


def _hydrate_pre_join_key(item: dict[str, Any]) -> dict[str, Any]:
    """Hydrate official pre_join_derivations[] → blueprint.preJoinKeys."""
    hydrated = _hydrate_derivation(item)
    return {
        "id": hydrated["id"],
        "outputName": hydrated["variableName"],
        "mode": hydrated["mode"],
        "operation": hydrated["operation"],
        "args": hydrated["args"],
        "pattern": hydrated["pattern"],
        "replacement": hydrated["replacement"],
        "advancedExpression": hydrated["advancedExpression"],
        "comment": hydrated["comment"],
        "nativeCase": hydrated["nativeCase"],
    }


def _hydrate_derivation(derivation: dict[str, Any]) -> dict[str, Any]:
    transform = str(derivation.get("transform_type") or "EXPRESSION")
    variable = str(derivation.get("variable_name") or "")
    comment = str(derivation.get("comment") or "")

    if transform == "REGEXP_REPLACE":
        return {
            "id": str(uuid.uuid4()),
            "variableName": variable,
            "mode": "visual",
            "operation": "REGEXP_REPLACE",
            "args": [str(derivation.get("source") or ""), ""],
            "pattern": str(derivation.get("pattern") or ""),
            "replacement": str(derivation.get("replacement") or ""),
            "advancedExpression": "",
            "comment": comment,
            "nativeCase": None,
        }

    if transform == "CASE":
        return {
            "id": str(uuid.uuid4()),
            "variableName": variable,
            "mode": "advanced",
            "operation": "CASE_WHEN",
            "args": [],
            "pattern": "",
            "replacement": "",
            "advancedExpression": "",
            "comment": comment,
            "nativeCase": _hydrate_native_case(derivation),
        }

    return {
        "id": str(uuid.uuid4()),
        "variableName": variable,
        "mode": "advanced",
        "operation": "CASE_WHEN",
        "args": [],
        "pattern": "",
        "replacement": "",
        "advancedExpression": str(derivation.get("expression") or ""),
        "comment": comment,
        "nativeCase": None,
    }


def _hydrate_native_case(derivation: dict[str, Any]) -> dict[str, Any] | None:
    branches_in = list(derivation.get("branches") or [])
    if not branches_in:
        return None

    branches: list[dict[str, Any]] = []
    for branch in branches_in:
        if not isinstance(branch, dict):
            continue
        when = branch.get("when")
        if not isinstance(when, dict):
            continue
        hydrated_when = _hydrate_filter_node(when)
        if hydrated_when.get("kind") == "expression":
            continue
        branches.append(
            {
                "id": str(uuid.uuid4()),
                "when": hydrated_when,
                "then": branch.get("then"),
            }
        )

    if not branches:
        return None

    return {
        "branches": branches,
        "elseValue": derivation.get("else"),
    }


def _cast_engine_to_ui(cast: str) -> str:
    mapping = {
        "int64": "int",
        "float64": "float",
        "str": "str",
        "datetime64[ns]": "str",
    }
    return mapping.get(cast, "str")


def _unquote_constant(value: str) -> str:
    trimmed = value.strip()
    if len(trimmed) >= 2 and (
        (trimmed.startswith("'") and trimmed.endswith("'"))
        or (trimmed.startswith('"') and trimmed.endswith('"'))
    ):
        inner = trimmed[1:-1]
        return inner.replace("\\'", "'").replace("\\\\", "\\")
    return trimmed


def _alias_from_file(file_name: str) -> str:
    stem = file_name.rsplit(".", 1)[0]
    cleaned = re.sub(r"[^a-zA-Z0-9_]+", "_", stem).strip("_").lower()
    return cleaned or "src"
