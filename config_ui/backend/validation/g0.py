"""G0 validation — reuses parent engine validator when available."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

import jsonschema
from jsonschema import Draft202012Validator

from backend.exceptions import G0ValidationError

logger = logging.getLogger(__name__)

_SCHEMA_PATH = (
    Path(__file__).resolve().parents[3] / "schema" / "config.schema.json"
)
_VALIDATOR: Draft202012Validator | None = None


def _load_jsonschema_validator() -> Draft202012Validator:
    global _VALIDATOR
    if _VALIDATOR is None:
        with _SCHEMA_PATH.open(encoding="utf-8") as handle:
            schema = json.load(handle)
        _VALIDATOR = Draft202012Validator(schema)
    return _VALIDATOR


def _validate_jsonschema_only(config: dict[str, Any]) -> None:
    validator = _load_jsonschema_validator()
    errors = sorted(validator.iter_errors(config), key=lambda err: list(err.path))
    if not errors:
        return
    details = [
        {
            "path": ".".join(str(part) for part in error.path) or "root",
            "field": ".".join(str(part) for part in error.path) or "root",
            "message": error.message,
        }
        for error in errors[:20]
    ]
    first = details[0]
    raise G0ValidationError(
        message=f"JSON Schema validation failed at '{first['path']}': {first['message']}",
        details=details,
    )


def validate_g0(config: dict[str, Any]) -> dict[str, Any]:
    """
    Run full G0 (JSON Schema + semantic rules).

    Prefers the parent ``csv_data_transformer`` validator; falls back to
    jsonschema-only if the package is not installed.
    """
    try:
        from csv_data_transformer.exceptions import ConfigValidationError
        from csv_data_transformer.pipeline.validator import validate_config_schema
    except ImportError:
        logger.warning(
            "csv_data_transformer not installed — G0 limited to JSON Schema"
        )
        _validate_jsonschema_only(config)
        return config

    try:
        validate_config_schema(config)
    except ConfigValidationError as exc:
        details = [
            {
                "path": d.field or "root",
                "field": d.field,
                "message": d.message,
            }
            for d in exc.details
        ]
        if not details:
            details = [{"path": "root", "message": exc.message}]
        raise G0ValidationError(
            message=exc.message,
            blueprint_id=exc.blueprint_id,
            details=details,
        ) from exc

    logger.info(
        "G0 pass migration_id=%s blueprints=%s",
        config.get("migration_id"),
        len(config.get("blueprints") or []),
    )
    return config


def path_to_section(path: str) -> str:
    """Map a config JSON path hint to a wizard section id."""
    lower = path.lower()
    if "post_filter" in lower:
        return "post-filters"
    if "pre_filter" in lower:
        return "pre-filters"
    if "mapping" in lower:
        return "mapping"
    if "derivation" in lower:
        return "derivations"
    if "join" in lower:
        return "joins"
    if "target" in lower:
        return "target"
    if "source" in lower or "connection" in lower or "root_table" in lower:
        return "sources"
    return "sources"
