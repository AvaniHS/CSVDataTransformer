"""Map domain exceptions to JSON error responses."""

from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from backend.api.schemas.errors import ErrorDetail, ErrorResponse
from backend.exceptions import (
    ConfigBuildError,
    ConfigUIError,
    G0ValidationError,
    NotImplementedYetError,
    SessionNotFoundError,
    UploadValidationError,
)

logger = logging.getLogger(__name__)


def _to_error_response(exc: ConfigUIError) -> ErrorResponse:
    details: list[ErrorDetail] = []
    for item in exc.details:
        if isinstance(item, dict):
            details.append(
                ErrorDetail(
                    path=item.get("path"),
                    message=str(item.get("message", "")),
                    field=item.get("field"),
                )
            )
    return ErrorResponse(
        error=exc.error_code,
        message=exc.message,
        gate=exc.gate,
        blueprint_id=exc.blueprint_id,
        details=details,
    )


def _status_for_error(exc: ConfigUIError) -> int:
    if isinstance(exc, SessionNotFoundError):
        return 404
    if isinstance(exc, NotImplementedYetError):
        return 501
    if isinstance(exc, (UploadValidationError, G0ValidationError, ConfigBuildError)):
        return 422
    if exc.error_code in {"session_error", "bad_request"}:
        return 400
    return 400


def register_exception_handlers(app: FastAPI) -> None:
    """Register handlers for domain exceptions and unhandled errors."""

    @app.exception_handler(ConfigUIError)
    async def config_ui_error_handler(
        request: Request,
        exc: ConfigUIError,
    ) -> JSONResponse:
        status = _status_for_error(exc)
        logger.error(
            "error=%s message=%s gate=%s",
            exc.error_code,
            exc.message,
            exc.gate,
        )
        return JSONResponse(
            status_code=status,
            content=_to_error_response(exc).model_dump(),
        )

    @app.exception_handler(Exception)
    async def unhandled_error_handler(
        request: Request,
        exc: Exception,
    ) -> JSONResponse:
        logger.exception("Unhandled error: %s", exc)
        return JSONResponse(
            status_code=500,
            content=ErrorResponse(
                error="internal_error",
                message="An unexpected internal error occurred",
            ).model_dump(),
        )
