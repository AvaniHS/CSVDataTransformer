"""Domain exceptions for the config UI backend."""

from __future__ import annotations


class ConfigUIError(Exception):
    """Base error for config UI domain failures."""

    def __init__(
        self,
        message: str,
        *,
        error_code: str = "config_ui_error",
        gate: str | None = None,
        blueprint_id: str | None = None,
        details: list[dict] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.error_code = error_code
        self.gate = gate
        self.blueprint_id = blueprint_id
        self.details = details or []


class SessionError(ConfigUIError):
    """Session lifecycle or lookup failure."""

    def __init__(
        self,
        message: str,
        *,
        session_id: str,
        error_code: str = "session_error",
        **kwargs: object,
    ) -> None:
        super().__init__(message, error_code=error_code, **kwargs)  # type: ignore[arg-type]
        self.session_id = session_id


class SessionNotFoundError(SessionError):
    def __init__(self, session_id: str) -> None:
        super().__init__(
            f"Session '{session_id}' was not found",
            session_id=session_id,
            error_code="session_not_found",
        )


class UploadValidationError(ConfigUIError):
    """Upload rejected by server-side rules."""

    def __init__(
        self,
        message: str,
        *,
        session_id: str,
        file_role: str,
        details: list[dict] | None = None,
    ) -> None:
        super().__init__(
            message,
            error_code="upload_validation_failed",
            details=details,
        )
        self.session_id = session_id
        self.file_role = file_role


class ConfigBuildError(ConfigUIError):
    """Config assembly failed."""

    def __init__(
        self,
        message: str,
        *,
        blueprint_id: str | None = None,
        details: list[dict] | None = None,
    ) -> None:
        super().__init__(
            message,
            error_code="config_build_failed",
            blueprint_id=blueprint_id,
            details=details,
        )


class G0ValidationError(ConfigUIError):
    """G0 schema or semantic validation failed."""

    def __init__(
        self,
        message: str,
        *,
        blueprint_id: str | None = None,
        details: list[dict] | None = None,
    ) -> None:
        super().__init__(
            message,
            error_code="validation_failed",
            gate="G0",
            blueprint_id=blueprint_id,
            details=details,
        )


class NotImplementedYetError(ConfigUIError):
    """Endpoint reserved for a later checklist step."""

    def __init__(self, message: str) -> None:
        super().__init__(message, error_code="not_implemented")
