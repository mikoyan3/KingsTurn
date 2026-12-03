"""ASGI entry point: ``uvicorn kingsturn.main:app``."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from kingsturn import __version__
from kingsturn.adapters.http import health
from kingsturn.config import Settings, get_settings


def create_app(settings: Settings | None = None) -> FastAPI:
    """Build the FastAPI application. Tests pass their own ``settings``."""
    settings = settings or get_settings()
    app = FastAPI(
        title="KingsTurn API",
        version=__version__,
        description="Configure AI chess agents, run games between them, and compare the results.",
    )
    app.state.settings = settings
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(health.router, prefix="/api")
    return app


app = create_app()
