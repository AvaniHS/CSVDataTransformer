"""Session domain service — thin orchestration over storage."""

from __future__ import annotations

from typing import Any

from backend.storage.session_store import SessionStore


class SessionService:
    def __init__(self, store: SessionStore) -> None:
        self._store = store

    def create_session(self) -> str:
        return self._store.create()

    def get_session(self, session_id: str) -> dict[str, Any]:
        return self._store.read_state(session_id)

    def save_workspace(self, session_id: str, workspace: dict[str, Any]) -> None:
        self._store.write_workspace(session_id, workspace)

    def update_metadata(
        self,
        session_id: str,
        patch: dict[str, Any],
    ) -> dict[str, Any]:
        return self._store.update_metadata(session_id, patch)

    def upsert_blueprint(
        self,
        session_id: str,
        blueprint_id: str,
        blueprint: dict[str, Any],
    ) -> dict[str, Any]:
        return self._store.upsert_blueprint(session_id, blueprint_id, blueprint)

    def save_upload(
        self,
        session_id: str,
        *,
        role: str,
        original_name: str,
        content: bytes,
    ):
        return self._store.save_upload(
            session_id,
            role=role,
            original_name=original_name,
            content=content,
        )

    def delete_session(self, session_id: str) -> None:
        self._store.delete(session_id)
