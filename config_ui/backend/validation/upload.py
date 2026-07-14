"""CSV upload parsing and header-only target checks."""

from __future__ import annotations

import csv
import io
import re
from typing import Any

from backend.exceptions import UploadValidationError

_SAMPLE_ROW_LIMIT = 5
_BOOL_VALUES = {"true", "false", "yes", "no", "y", "n", "0", "1"}
_NUMBER_RE = re.compile(r"^-?\d+(\.\d+)?$")
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}")


def _infer_type(values: list[str]) -> str:
    non_empty = [v.strip() for v in values if v and v.strip()]
    if not non_empty:
        return "string"
    if all(_NUMBER_RE.match(v) for v in non_empty):
        return "number"
    lowered = [v.lower() for v in non_empty]
    if all(v in _BOOL_VALUES for v in lowered):
        return "boolean"
    if all(_DATE_RE.match(v) for v in non_empty):
        return "date"
    return "string"


def parse_source_csv(
    content: bytes,
    *,
    session_id: str,
    file_name: str,
) -> dict[str, Any]:
    text = _decode(content, session_id=session_id, file_role="source")
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise UploadValidationError(
            f"Source CSV '{file_name}' has no header row",
            session_id=session_id,
            file_role="source",
        )

    rows: list[dict[str, str]] = []
    for row in reader:
        rows.append({k: (v if v is not None else "") for k, v in row.items() if k})

    columns = []
    for name in reader.fieldnames:
        if not name:
            continue
        sample_values = [r.get(name, "") for r in rows[:50]]
        columns.append(
            {
                "name": name,
                "inferredType": _infer_type(sample_values),
            }
        )

    return {
        "columns": columns,
        "sampleRows": rows[:_SAMPLE_ROW_LIMIT],
    }


def parse_target_csv(
    content: bytes,
    *,
    session_id: str,
    file_name: str,
) -> dict[str, Any]:
    """Targets must be header-only — any data row is rejected."""
    text = _decode(content, session_id=session_id, file_role="target")
    reader = csv.reader(io.StringIO(text))
    try:
        header = next(reader)
    except StopIteration as exc:
        raise UploadValidationError(
            f"Target CSV '{file_name}' is empty",
            session_id=session_id,
            file_role="target",
        ) from exc

    names = [h.strip() for h in header if h and h.strip()]
    if not names:
        raise UploadValidationError(
            f"Target CSV '{file_name}' has no header columns",
            session_id=session_id,
            file_role="target",
        )

    data_rows = 0
    for row in reader:
        if any(cell.strip() for cell in row):
            data_rows += 1

    if data_rows > 0:
        raise UploadValidationError(
            f"Target CSV '{file_name}' must be header-only "
            f"({data_rows} data row(s) found)",
            session_id=session_id,
            file_role="target",
            details=[
                {
                    "path": "targets",
                    "message": "Target templates must contain only a header row",
                }
            ],
        )

    return {
        "columns": [{"name": name, "inferredType": "string"} for name in names],
        "dataRowsStripped": 0,
    }


def _decode(content: bytes, *, session_id: str, file_role: str) -> str:
    if not content:
        raise UploadValidationError(
            "Uploaded file is empty",
            session_id=session_id,
            file_role=file_role,
        )
    for encoding in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            return content.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise UploadValidationError(
        "Could not decode CSV as UTF-8",
        session_id=session_id,
        file_role=file_role,
    )
