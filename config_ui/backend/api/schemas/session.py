"""Session and workspace request/response DTOs."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class SessionMetadataDto(BaseModel):
    model_config = ConfigDict(populate_by_name=True, serialize_by_alias=True)

    migration_id: str = Field(alias="migrationId", default="mig_new_config")
    client_id: str = Field(alias="clientId", default="client_demo")
    version: str = "1.0.0"


class WorkspaceSnapshot(BaseModel):
    """Full FE workspace blob — stored and returned as camelCase JSON."""

    model_config = ConfigDict(
        populate_by_name=True,
        serialize_by_alias=True,
        extra="allow",
    )

    metadata: dict[str, Any]
    active_blueprint_id: str = Field(alias="activeBlueprintId")
    blueprints: list[dict[str, Any]]
    source_files: list[dict[str, Any]] = Field(
        default_factory=list,
        alias="sourceFiles",
    )
    target_files: list[dict[str, Any]] = Field(
        default_factory=list,
        alias="targetFiles",
    )


class CreateSessionResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True, serialize_by_alias=True)

    session_id: str = Field(alias="sessionId")


class SessionResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True, serialize_by_alias=True)

    session_id: str = Field(alias="sessionId")
    workspace: WorkspaceSnapshot | None = None


class MetadataUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="allow")

    migration_id: str | None = Field(default=None, alias="migrationId")
    client_id: str | None = Field(default=None, alias="clientId")
    version: str | None = None


class ColumnSchemaDto(BaseModel):
    model_config = ConfigDict(populate_by_name=True, serialize_by_alias=True)

    name: str
    inferred_type: str = Field(alias="inferredType")


class SourceUploadResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True, serialize_by_alias=True)

    file_name: str = Field(alias="fileName")
    stored_as: str = Field(alias="storedAs")
    columns: list[ColumnSchemaDto]
    sample_rows: list[dict[str, str]] = Field(alias="sampleRows")


class TargetUploadResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True, serialize_by_alias=True)

    file_name: str = Field(alias="fileName")
    stored_as: str = Field(alias="storedAs")
    columns: list[ColumnSchemaDto]
    data_rows_stripped: int = Field(alias="dataRowsStripped", default=0)
