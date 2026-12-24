"""ASGI entry point: ``uvicorn kingsturn.main:app``."""

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import anyio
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
from kingsturn.application.game_worker import GameWorker
from kingsturn.composition import (
    AppDependencies,
    SqlRepositories,
    game_worker,
    spending_guard,
    utc_now,
)
from kingsturn.config import Settings, get_settings
from kingsturn.observability import REQUEST_ID_HEADER, RequestIdMiddleware, configure_logging

# The order the routes are listed in the OpenAPI document.
_ROUTERS = tuple(
    module.router
    for module in (
        health,
        experiments,
        results,
        spending,
        games,
        evaluations,
        exports,
        queue,
        harness_versions,
        models,
        tool_sets,
    )
)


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

    app = FastAPI(
        lifespan=lambda _: _hosting_the_worker(settings, dependencies, repositories),
        title="KingsTurn API",
        version=__version__,
        description="Configure AI chess agents, run games between them, and compare the results.",
    )
    install_problem_details(app)  # before the middleware below, which goes round its own
    _hand_to_routes(app, settings, dependencies, repositories)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=[REQUEST_ID_HEADER],
    )
    # Outermost, so every line written while handling a request carries its ID.
    app.add_middleware(RequestIdMiddleware)
    for router in _ROUTERS:
        app.include_router(router, prefix="/api")
    return app


@asynccontextmanager
async def _hosting_the_worker(
    settings: Settings, dependencies: AppDependencies, repositories: SqlRepositories | None
) -> AsyncIterator[None]:
    """The app's lifespan: the Game worker runs beside the API, if this process hosts it, and the
    dependencies are closed on the way out."""
    # One worker, one Game at a time. Cancelling it on shutdown leaves a Game in play as it is;
    # the stale-Game sweep (#68, run by the worker as it starts) aborts it.
    # In Azure the Game runner job hosts the worker instead (``runner.py``, ADR-0034).
    worker = (
        game_worker(settings, dependencies, repositories) if settings.game_worker_enabled else None
    )
    running = anyio.CancelScope()
    task = asyncio.create_task(_run_in(running, worker)) if worker else None
    try:
        yield
    finally:
        if task is not None:
            # The scope, not the task: ``task.cancel()`` does not wait for the thread that is taking
            # the worker lock, which would then be taken after the worker released it (#368).
            running.cancel()
            await task
        await dependencies.aclose()


async def _run_in(scope: anyio.CancelScope, worker: GameWorker) -> None:
    with scope:
        await worker.run_forever()


def _hand_to_routes(
    app: FastAPI,
    settings: Settings,
    dependencies: AppDependencies,
    repositories: SqlRepositories | None,
) -> None:
    """Leave on ``app.state`` what ``adapters/http/dependencies.py`` gives the routes."""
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


app = create_app()
