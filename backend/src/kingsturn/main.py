"""ASGI entry point: ``uvicorn kingsturn.main:app``."""

from dataclasses import dataclass, field

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from kingsturn import __version__
from kingsturn.adapters.http import games, health
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.providers.foundry import FoundryModelClient, entra_token_provider
from kingsturn.application.ports.model_client import ModelClient
from kingsturn.application.ports.tools import ToolServer
from kingsturn.config import Settings, get_settings
from kingsturn.observability import RequestIdMiddleware, configure_logging


@dataclass(frozen=True)
class AppDependencies:
    """Collaborators the API uses. Tests pass their own; production builds them from settings.

    New adapters (model client, referee, …) are added here as fields, so a test can replace any
    one of them without touching the rest.
    """

    database: Database | None = None
    model_client: ModelClient | None = None
    tool_server: ToolServer = field(default_factory=McpToolServer)

    @classmethod
    def from_settings(cls, settings: Settings) -> "AppDependencies":
        """Build the production dependencies described by ``settings``."""
        database = Database(settings.database_url) if settings.database_url else None
        model_client: ModelClient | None = None
        if settings.foundry_endpoint is not None:
            api_key = settings.foundry_api_key
            model_client = FoundryModelClient(
                endpoint=settings.foundry_endpoint,
                api_key=api_key.get_secret_value() if api_key else None,
                token_provider=None if api_key else entra_token_provider(),
            )
        return cls(database=database, model_client=model_client)


def create_app(
    settings: Settings | None = None, dependencies: AppDependencies | None = None
) -> FastAPI:
    """Build the FastAPI application. Tests pass their own ``settings`` and ``dependencies``."""
    settings = settings or get_settings()
    configure_logging(settings.log_level)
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
        expose_headers=["X-Request-ID"],
    )
    # Outermost, so every line written while handling a request carries its ID.
    app.add_middleware(RequestIdMiddleware)
    app.include_router(health.router, prefix="/api")
    app.include_router(games.router, prefix="/api")
    return app


app = create_app()
