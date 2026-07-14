"""FastAPI dependency wiring."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from backend.storage.session_store import SessionStore


@lru_cache
def get_session_store() -> SessionStore:
    """Shared session store rooted under backend/.sessions."""
    base = Path(__file__).resolve().parents[1] / ".sessions"
    return SessionStore(base_dir=base)
