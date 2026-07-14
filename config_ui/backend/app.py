"""FastAPI application factory for the Config UI backend."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.exception_handlers import register_exception_handlers
from backend.api.middleware import RequestIdMiddleware
from backend.api.routes import config, health, session


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    app = FastAPI(
        title="CSV Data Transformer — Config UI API",
        description=(
            "Session, upload, and config-authoring APIs for the Config UI wizard. "
            "Prefix: /api/v1/"
        ),
        version="0.1.0",
        docs_url="/api/v1/docs",
        redoc_url="/api/v1/redoc",
        openapi_url="/api/v1/openapi.json",
        openapi_tags=[
            {"name": "Health", "description": "Liveness check"},
            {
                "name": "Session",
                "description": "Upload session + workspace persistence",
            },
            {
                "name": "Config",
                "description": "Validate / generate / import (step 17+)",
            },
        ],
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_middleware(RequestIdMiddleware)
    register_exception_handlers(app)

    app.include_router(health.router, prefix="/api/v1")
    app.include_router(session.router, prefix="/api/v1")
    app.include_router(config.router, prefix="/api/v1")

    return app


app = create_app()
