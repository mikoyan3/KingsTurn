"""ASGI entry point: ``uvicorn kingsturn.main:app``."""

import asyncio
import contextlib
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from kingsturn import __version__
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
    tool_sets,
)
from kingsturn.adapters.http.problems import install_problem_details
from kingsturn.composition import (
    AppDependencies,
    SqlRepositories,
    game_worker,
    spending_guard,
    utc_now,
)
from kingsturn.config import Settings, get_settings
from kingsturn.observability import RequestIdMiddleware, configure_logging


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
        # In Azure the Game runner job hosts the worker instead (``runner.py``, ADR-0034).
        worker = (
            game_worker(settings, dependencies, repositories)
            if settings.game_worker_enabled
            else None
        )
        task = asyncio.create_task(worker.run_forever()) if worker else None
        try:
            yield
        finally:
            if task is not None:
                task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await task
            await dependencies.aclose()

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
    app.state.spending_guard = spending_guard(settings, repositories)
    app.state.now = utc_now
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
    app.include_router(tool_sets.router, prefix="/api")
    return app


app = create_app()
