"""ASGI entry point: ``uvicorn kingsturn.main:app``."""

import asyncio
import contextlib
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from datetime import UTC, datetime

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from kingsturn import __version__
from kingsturn.adapters.engine.stockfish import StockfishReferee, find_stockfish
from kingsturn.adapters.http import (
    evaluations,
    experiments,
    exports,
    games,
    harness_versions,
    health,
    models,
    queue,
    results,
    spending,
)
from kingsturn.adapters.http.problems import install_problem_details
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import (
    SqlConfigurationRepository,
    SqlEvaluationRepository,
    SqlGameQueue,
    SqlGameRepository,
    SqlResultsRepository,
    SqlSpendRepository,
)
from kingsturn.adapters.providers.foundry import FoundryModelClient, entra_token_provider
from kingsturn.application.game_evaluation import GameEvaluator
from kingsturn.application.game_queue import SeedSource, draw_seed
from kingsturn.application.game_worker import GameWorker
from kingsturn.application.ports.model_client import ModelClient
from kingsturn.application.ports.referee import Referee
from kingsturn.application.ports.tools import ToolServer
from kingsturn.application.spending_guard import SpendingGuard
from kingsturn.config import Settings, get_settings
from kingsturn.domain.lineup import LINEUP, LineupModel
from kingsturn.domain.pricing import CURRENT_PRICE_TABLE, PriceTable
from kingsturn.domain.referee import REFEREE_SETTINGS_V1, RefereeSettings
from kingsturn.observability import RequestIdMiddleware, bound_request_id, configure_logging


@dataclass(frozen=True)
class AppDependencies:
    """Collaborators the API uses. Tests pass their own; production builds them from settings.

    New adapters (model client, referee, …) are added here as fields, so a test can replace any
    one of them without touching the rest.
    """

    database: Database | None = None
    model_client: ModelClient | None = None
    tool_server: ToolServer = field(default_factory=McpToolServer)
    referee: Referee | None = None
    # The settings the worker evaluates every finished Game with (#125).
    referee_settings: RefereeSettings = REFEREE_SETTINGS_V1
    # Draws each queued Game's sampling seed (#26); tests pin it so served JSON is reproducible.
    seed_source: SeedSource = draw_seed
    # Whether the worker holds the queue at the Spending caps (#27). Always on in production; off
    # only in tests that must play a Model missing from the Price table, whose cost the caps
    # cannot estimate.
    spending_caps: bool = True
    # Called after every poll of the Game worker, so a test can wait for real polls (#148).
    worker_polled: Callable[[], None] = lambda: None
    # The Model lineup and the Price table the Models screen lists (#29); tests pass their own to
    # show a Model without a price or a check result. Only the Models screen reads these: Games
    # are priced and capped with ``CURRENT_PRICE_TABLE`` whatever is passed here.
    lineup: tuple[LineupModel, ...] = LINEUP
    price_table: PriceTable = CURRENT_PRICE_TABLE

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
        stockfish = settings.stockfish_path or find_stockfish()
        referee = StockfishReferee(stockfish) if stockfish else None
        return cls(database=database, model_client=model_client, referee=referee)


@dataclass(frozen=True)
class SqlRepositories:
    """One SQL adapter per persistence port, all over the database's one session factory (#165)."""

    games: SqlGameRepository
    queue: SqlGameQueue
    spend: SqlSpendRepository
    evaluations: SqlEvaluationRepository
    configuration: SqlConfigurationRepository
    results: SqlResultsRepository

    @classmethod
    def of(cls, database: Database) -> "SqlRepositories":
        return cls(
            games=SqlGameRepository(database),
            queue=SqlGameQueue(database),
            spend=SqlSpendRepository(database),
            evaluations=SqlEvaluationRepository(database),
            configuration=SqlConfigurationRepository(database),
            results=SqlResultsRepository(database),
        )


def _game_worker(
    settings: Settings, dependencies: AppDependencies, repositories: SqlRepositories | None
) -> GameWorker | None:
    """The worker that plays queued Games, if there is a database and a Model to play them with."""
    if repositories is None or dependencies.model_client is None:
        return None
    evaluator = (
        None
        if dependencies.referee is None
        else GameEvaluator(
            repositories.games, repositories.evaluations, dependencies.referee, now=_now
        )
    )
    return GameWorker(
        repositories.games,
        model_client=dependencies.model_client,
        tool_server=dependencies.tool_server,
        now=_now,
        poll_interval_seconds=settings.game_poll_interval_seconds,
        request_context=bound_request_id,
        evaluator=evaluator,
        referee_settings=dependencies.referee_settings,
        queue=repositories.queue,
        spending_guard=_spending_guard(settings, repositories)
        if dependencies.spending_caps
        else None,
        polled=dependencies.worker_polled,
    )


def _spending_guard(
    settings: Settings, repositories: SqlRepositories | None
) -> SpendingGuard | None:
    """The Spending caps' check (#27), if there is a database to read the spend from."""
    if repositories is None:
        return None
    return SpendingGuard(
        repositories.queue,
        repositories.spend,
        repositories.configuration,
        global_cap_usd=settings.global_spending_cap_usd,
    )


def _now() -> datetime:
    return datetime.now(UTC)


def create_app(
    settings: Settings | None = None, dependencies: AppDependencies | None = None
) -> FastAPI:
    """Build the FastAPI application. Tests pass their own ``settings`` and ``dependencies``."""
    settings = settings or get_settings()
    configure_logging(settings.log_level, settings.third_party_log_level)
    dependencies = dependencies or AppDependencies.from_settings(settings)
    # Built once: the routes and the worker share the same adapters.
    repositories = (
        None if dependencies.database is None else SqlRepositories.of(dependencies.database)
    )

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        # One worker, one Game at a time. Cancelling it on shutdown leaves a Game in play as it is;
        # the stale-Game sweep (#68, run by the worker as it starts) aborts it.
        worker = _game_worker(settings, dependencies, repositories)
        task = asyncio.create_task(worker.run_forever()) if worker else None
        try:
            yield
        finally:
            if task is not None:
                task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await task
            # Each close runs even if an earlier one fails (an engine process already gone).
            async with contextlib.AsyncExitStack() as closing:
                if isinstance(dependencies.model_client, FoundryModelClient):
                    closing.push_async_callback(dependencies.model_client.aclose)
                if isinstance(dependencies.referee, StockfishReferee):
                    closing.push_async_callback(dependencies.referee.aclose)

    app = FastAPI(
        lifespan=lifespan,
        title="KingsTurn API",
        version=__version__,
        description="Configure AI chess agents, run games between them, and compare the results.",
    )
    install_problem_details(app)
    app.state.settings = settings
    app.state.dependencies = dependencies
    # The HTTP adapter gets its repositories, clock and Model client from here, never from the
    # database (#106), and only through the providers in adapters/http/dependencies.py (#150).
    # One adapter per port (#165); without a database, each is ``None`` and its provider says 503.
    app.state.game_repository = None if repositories is None else repositories.games
    app.state.evaluation_repository = None if repositories is None else repositories.evaluations
    app.state.game_queue = None if repositories is None else repositories.queue
    # The caps' reads and estimate; whether the worker enforces them is ``spending_caps``.
    app.state.spending_guard = _spending_guard(settings, repositories)
    app.state.now = _now
    app.state.configuration_repository = (
        None if repositories is None else repositories.configuration
    )
    app.state.harness_versions = app.state.configuration_repository
    app.state.experiments = app.state.configuration_repository
    app.state.results_repository = None if repositories is None else repositories.results
    app.state.spend_breakdown = None if repositories is None else repositories.spend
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
    app.include_router(experiments.router, prefix="/api")
    app.include_router(results.router, prefix="/api")
    app.include_router(spending.router, prefix="/api")
    app.include_router(games.router, prefix="/api")
    app.include_router(evaluations.router, prefix="/api")
    app.include_router(exports.router, prefix="/api")
    app.include_router(queue.router, prefix="/api")
    app.include_router(harness_versions.router, prefix="/api")
    app.include_router(models.router, prefix="/api")
    return app


app = create_app()
