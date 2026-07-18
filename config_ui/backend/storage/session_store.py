"""Session workspace persistence on disk."""

from __future__ import annotations

import json
import re
import shutil
import uuid
from pathlib import Path
from typing import Any

from backend.exceptions import SessionError, SessionNotFoundError

_SAFE_SESSION_ID = re.compile(r"^[a-f0-9\-]{8,64}$", re.IGNORECASE)
_SAFE_FILENAME = re.compile(r"^[A-Za-z0-9._\- ]+$")


class SessionStore:
    """One isolated directory per session under ``base_dir``."""

    def __init__(self, base_dir: Path) -> None:
        self.base_dir = base_dir
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def create(self) -> str:
        session_id = str(uuid.uuid4())
        root = self._session_root(session_id)
        root.mkdir(parents=True, exist_ok=False)
        (root / "uploads" / "sources").mkdir(parents=True)
        (root / "uploads" / "targets").mkdir(parents=True)
        self._write_state(
            session_id,
            {
                "session_id": session_id,
                "workspace": None,
            },
        )
        return session_id

    def exists(self, session_id: str) -> bool:
        self._assert_session_id(session_id)
        return self._state_path(session_id).is_file()

    def require(self, session_id: str) -> None:
        if not self.exists(session_id):
            raise SessionNotFoundError(session_id)

    def read_state(self, session_id: str) -> dict[str, Any]:
        self.require(session_id)
        raw = self._state_path(session_id).read_text(encoding="utf-8")
        return json.loads(raw)

    def write_workspace(self, session_id: str, workspace: dict[str, Any]) -> None:
        self.require(session_id)
        state = self.read_state(session_id)
        state["workspace"] = workspace
        self._write_state(session_id, state)

    def update_metadata(self, session_id: str, patch: dict[str, Any]) -> dict[str, Any]:
        self.require(session_id)
        state = self.read_state(session_id)
        workspace = state.get("workspace") or {
            "metadata": {},
            "activeBlueprintId": "",
            "blueprints": [],
            "sourceFiles": [],
            "targetFiles": [],
        }
        metadata = dict(workspace.get("metadata") or {})
        metadata.update({k: v for k, v in patch.items() if v is not None})
        workspace["metadata"] = metadata
        state["workspace"] = workspace
        self._write_state(session_id, state)
        return workspace

    def upsert_blueprint(
        self,
        session_id: str,
        blueprint_id: str,
        blueprint: dict[str, Any],
    ) -> dict[str, Any]:
        self.require(session_id)
        state = self.read_state(session_id)
        workspace = state.get("workspace")
        if not workspace:
            raise SessionError(
                "Workspace is empty; PUT workspace first",
                session_id=session_id,
                error_code="bad_request",
            )
        blueprints = list(workspace.get("blueprints") or [])
        replaced = False
        for index, existing in enumerate(blueprints):
            if existing.get("id") == blueprint_id:
                blueprints[index] = blueprint
                replaced = True
                break
        if not replaced:
            blueprints.append(blueprint)
        workspace["blueprints"] = blueprints
        state["workspace"] = workspace
        self._write_state(session_id, state)
        return workspace

    def save_upload(
        self,
        session_id: str,
        *,
        role: str,
        original_name: str,
        content: bytes,
    ) -> Path:
        self.require(session_id)
        safe_name = self._safe_filename(original_name)
        folder = self._session_root(session_id) / "uploads" / role
        folder.mkdir(parents=True, exist_ok=True)
        destination = folder / safe_name
        destination.write_bytes(content)
        return destination

    def delete(self, session_id: str) -> None:
        self.require(session_id)
        shutil.rmtree(self._session_root(session_id))

    def _write_state(self, session_id: str, state: dict[str, Any]) -> None:
        path = self._state_path(session_id)
        path.write_text(
            json.dumps(state, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )

    def _session_root(self, session_id: str) -> Path:
        self._assert_session_id(session_id)
        return self.base_dir / session_id

    def _state_path(self, session_id: str) -> Path:
        return self._session_root(session_id) / "state.json"

    @staticmethod
    def _assert_session_id(session_id: str) -> None:
        if not _SAFE_SESSION_ID.match(session_id):
            raise SessionError(
                "Invalid session id",
                session_id=session_id,
                error_code="bad_request",
            )
        if ".." in session_id or "/" in session_id or "\\" in session_id:
            raise SessionError(
                "Invalid session id",
                session_id=session_id,
                error_code="bad_request",
            )

    @staticmethod
    def _safe_filename(name: str) -> str:
        base = Path(name).name
        if not base or not _SAFE_FILENAME.match(base):
            raise SessionError(
                f"Unsafe filename: {name!r}",
                session_id="n/a",
                error_code="bad_request",
            )
        if ".." in base:
            raise SessionError(
                f"Unsafe filename: {name!r}",
                session_id="n/a",
                error_code="bad_request",
            )
        return base
