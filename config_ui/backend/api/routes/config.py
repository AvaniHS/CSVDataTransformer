"""Config validate / generate / export / import."""

from __future__ import annotations

import json
import logging
from typing import Any

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response

from backend.api.dependencies import get_session_store
from backend.api.schemas.config import (
    GenerateRequest,
    GenerateResponse,
    ImportRequest,
    ImportResponse,
    ValidateRequest,
    ValidateResponse,
)
from backend.api.schemas.session import WorkspaceSnapshot
from backend.domain.assembler import assemble_engine_config
from backend.domain.hydrator import hydrate_workspace_from_config
from backend.domain.session import SessionService
from backend.exceptions import ConfigBuildError
from backend.storage.session_store import SessionStore
from backend.validation.g0 import validate_g0

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/config", tags=["Config"])


def _service(store: SessionStore = Depends(get_session_store)) -> SessionService:
    return SessionService(store)


def _workspace_for_session(
    service: SessionService,
    session_id: str,
) -> dict[str, Any]:
    state = service.get_session(session_id)
    workspace = state.get("workspace")
    if not workspace:
        raise ConfigBuildError(
            "Session has no saved workspace — edit the config and wait for save",
            blueprint_id=None,
        )
    return workspace


def _generate_from_session(
    service: SessionService,
    session_id: str,
) -> dict[str, Any]:
    workspace = _workspace_for_session(service, session_id)
    config = assemble_engine_config(workspace)
    return validate_g0(config)


@router.post(
    "/validate",
    response_model=ValidateResponse,
    summary="G0-validate an engine config JSON",
    operation_id="validate_config",
)
def validate_config(body: ValidateRequest) -> ValidateResponse:
    validate_g0(body.config)
    return ValidateResponse(valid=True, message="G0 validation passed")


@router.post(
    "/generate",
    response_model=GenerateResponse,
    summary="Assemble config from session and run G0",
    operation_id="generate_config",
)
def generate_config(
    body: GenerateRequest,
    service: SessionService = Depends(_service),
) -> GenerateResponse:
    config = _generate_from_session(service, body.session_id)
    logger.info(
        "Config generated session_id=%s migration_id=%s",
        body.session_id,
        config.get("migration_id"),
    )
    return GenerateResponse(sessionId=body.session_id, config=config)


@router.get(
    "/export",
    summary="Download assembled config.json after G0",
    operation_id="export_config",
    responses={
        200: {
            "content": {"application/json": {}},
            "description": "config.json attachment",
        }
    },
)
def export_config(
    session_id: str = Query(..., alias="sessionId"),
    service: SessionService = Depends(_service),
) -> Response:
    config = _generate_from_session(service, session_id)
    payload = json.dumps(config, indent=2, ensure_ascii=False) + "\n"
    migration = str(config.get("migration_id") or "config")
    filename = f"{migration}.json"
    return Response(
        content=payload.encode("utf-8"),
        media_type="application/json",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
        },
    )


@router.post(
    "/import",
    response_model=ImportResponse,
    summary="G0-validate and hydrate a config into the session",
    operation_id="import_config",
)
def import_config(
    body: ImportRequest,
    service: SessionService = Depends(_service),
) -> ImportResponse:
    validate_g0(body.config)
    workspace = hydrate_workspace_from_config(body.config)
    service.save_workspace(body.session_id, workspace)
    logger.info(
        "Config imported session_id=%s migration_id=%s blueprints=%s",
        body.session_id,
        workspace.get("metadata", {}).get("migrationId"),
        len(workspace.get("blueprints") or []),
    )
    return ImportResponse(
        sessionId=body.session_id,
        workspace=WorkspaceSnapshot.model_validate(workspace),
        message="Config imported",
    )
