"""Session lifecycle, uploads, and workspace persistence."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, File, UploadFile

from backend.api.dependencies import get_session_store
from backend.api.schemas.session import (
    CreateSessionResponse,
    MetadataUpdateRequest,
    SessionResponse,
    SourceUploadResponse,
    TargetUploadResponse,
    WorkspaceSnapshot,
)
from backend.domain.session import SessionService
from backend.storage.session_store import SessionStore
from backend.validation.upload import parse_source_csv, parse_target_csv

router = APIRouter(tags=["Session"])


def _service(store: SessionStore = Depends(get_session_store)) -> SessionService:
    return SessionService(store)


@router.post("/session", response_model=CreateSessionResponse)
def create_session(service: SessionService = Depends(_service)) -> CreateSessionResponse:
    session_id = service.create_session()
    return CreateSessionResponse(sessionId=session_id)


@router.delete(
    "/session/{session_id}",
    status_code=204,
    summary="Delete session workspace",
    operation_id="delete_session",
)
def delete_session(
    session_id: str,
    service: SessionService = Depends(_service),
) -> None:
    service.delete_session(session_id)


@router.get("/session/{session_id}", response_model=SessionResponse)
def get_session(
    session_id: str,
    service: SessionService = Depends(_service),
) -> SessionResponse:
    state = service.get_session(session_id)
    workspace_raw = state.get("workspace")
    workspace = (
        WorkspaceSnapshot.model_validate(workspace_raw)
        if workspace_raw
        else None
    )
    return SessionResponse(sessionId=session_id, workspace=workspace)


@router.put("/session/{session_id}/workspace", response_model=SessionResponse)
def put_workspace(
    session_id: str,
    workspace: WorkspaceSnapshot,
    service: SessionService = Depends(_service),
) -> SessionResponse:
    payload = workspace.model_dump(by_alias=True)
    service.save_workspace(session_id, payload)
    return SessionResponse(sessionId=session_id, workspace=workspace)


@router.put("/session/{session_id}/metadata", response_model=SessionResponse)
def put_metadata(
    session_id: str,
    body: MetadataUpdateRequest,
    service: SessionService = Depends(_service),
) -> SessionResponse:
    patch: dict[str, Any] = {}
    if body.migration_id is not None:
        patch["migrationId"] = body.migration_id
    if body.client_id is not None:
        patch["clientId"] = body.client_id
    if body.version is not None:
        patch["version"] = body.version
    workspace_raw = service.update_metadata(session_id, patch)
    return SessionResponse(
        sessionId=session_id,
        workspace=WorkspaceSnapshot.model_validate(workspace_raw),
    )


@router.put("/session/{session_id}/blueprints/{blueprint_id}", response_model=SessionResponse)
def put_blueprint(
    session_id: str,
    blueprint_id: str,
    blueprint: dict[str, Any],
    service: SessionService = Depends(_service),
) -> SessionResponse:
    workspace_raw = service.upsert_blueprint(session_id, blueprint_id, blueprint)
    return SessionResponse(
        sessionId=session_id,
        workspace=WorkspaceSnapshot.model_validate(workspace_raw),
    )


@router.post(
    "/session/{session_id}/sources",
    response_model=SourceUploadResponse,
)
async def upload_source(
    session_id: str,
    file: UploadFile = File(...),
    service: SessionService = Depends(_service),
) -> SourceUploadResponse:
    content = await file.read()
    file_name = file.filename or "source.csv"
    parsed = parse_source_csv(
        content,
        session_id=session_id,
        file_name=file_name,
    )
    path = service.save_upload(
        session_id,
        role="sources",
        original_name=file_name,
        content=content,
    )
    return SourceUploadResponse(
        fileName=file_name,
        storedAs=path.name,
        columns=parsed["columns"],
        sampleRows=parsed["sampleRows"],
    )


@router.post(
    "/session/{session_id}/targets",
    response_model=TargetUploadResponse,
)
async def upload_target(
    session_id: str,
    file: UploadFile = File(...),
    service: SessionService = Depends(_service),
) -> TargetUploadResponse:
    content = await file.read()
    file_name = file.filename or "target.csv"
    parsed = parse_target_csv(
        content,
        session_id=session_id,
        file_name=file_name,
    )
    path = service.save_upload(
        session_id,
        role="targets",
        original_name=file_name,
        content=content,
    )
    return TargetUploadResponse(
        fileName=file_name,
        storedAs=path.name,
        columns=parsed["columns"],
        dataRowsStripped=parsed["dataRowsStripped"],
    )
