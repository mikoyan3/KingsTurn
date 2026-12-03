"""ASGI entry point: ``uvicorn kingsturn.main:app``."""

from dataclasses import dataclass

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from kingsturn import __version__
from kingsturn.adapters.http import health
from kingsturn.adapters.persistence.database import Database
from kingsturn.config import Settings, get_settings


@dataclass(frozen=True)
class AppDependencies:
    """Collaborators the API uses. Tests pass their own; production builds them from settings.

    New adapters (model client, referee, …) are added here as fields, so a test can replace any
    one of them without touching the rest.
    """

    database: Database | None = None

    @classmethod
    def from_settings(cls, settings: Settings) -> "AppDependencies":
        """Build the production dependencies described by ``settings``."""
        database = Database(settings.database_url) if settings.database_url else None
        return cls(database=database)


def create_app(
    settings: Settings | None = None, dependencies: AppDependencies | None = None
) -> FastAPI:
    """Build the FastAPI application. Tests pass their own ``settings`` and ``dependencies``."""
    settings = settings or get_settings()
    app = FastAPI(
        title="KingsTurn API",
        version=__version__,
        description="Configure AI chess agents, run games between them, and compare the results.",
    )
    app.state.settings = settings
    app.state.dependencies = dependencies or AppDependencies.from_settings(settings)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(health.router, prefix="/api")
    return app


app = create_app()
