"""Config validate / generate / export / import DTOs."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from backend.api.schemas.session import WorkspaceSnapshot


class ValidateRequest(BaseModel):
    config: dict[str, Any]


class ValidateResponse(BaseModel):
    valid: bool = True
    message: str = "G0 validation passed"


class GenerateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    session_id: str = Field(alias="sessionId")


class GenerateResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True, serialize_by_alias=True)

    session_id: str = Field(alias="sessionId")
    config: dict[str, Any]


class ImportRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    session_id: str = Field(alias="sessionId")
    config: dict[str, Any]


class ImportResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True, serialize_by_alias=True)

    session_id: str = Field(alias="sessionId")
    workspace: WorkspaceSnapshot
    message: str = "Config imported"
