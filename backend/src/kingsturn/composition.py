"""The composition root: builds the adapters and the Game worker from the settings (#35).

Shared by the two processes that host KingsTurn's backend: the API (``main.py``) and the
Game runner job (``runner.py``). Importing this module builds nothing.
"""

import contextlib
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime

from kingsturn.adapters.engine.stockfish import StockfishReferee, find_stockfish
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
from kingsturn.adapters.persistence.worker_lock import SqlWorkerLock
from kingsturn.adapters.providers.foundry import FoundryModelClient, entra_token_provider
from kingsturn.application.game_evaluation import GameEvaluator
from kingsturn.application.game_queue import SeedSource, draw_seed
from kingsturn.application.game_worker import GameWorker
from kingsturn.application.ports.model_client import ModelClient
from kingsturn.application.ports.referee import Referee
from kingsturn.application.ports.tools import ToolServer
from kingsturn.application.spending_guard import SpendingGuard
from kingsturn.config import Settings
from kingsturn.domain.lineup import LINEUP, LineupModel
from kingsturn.domain.pricing import CURRENT_PRICE_TABLE, PriceTable
from kingsturn.domain.referee import REFEREE_SETTINGS_V1, RefereeSettings
from kingsturn.observability import bound_request_id


@dataclass(frozen=True)
class AppDependencies:
    """Collaborators the API and the Game runner job use. Tests pass their own; production
    builds them from settings.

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

    async def aclose(self) -> None:
        """Close the Model client's connections and the Referee's Engine process.

        Each close runs even if an earlier one fails (an engine process already gone).
        """
        async with contextlib.AsyncExitStack() as closing:
            if isinstance(self.model_client, FoundryModelClient):
                closing.push_async_callback(self.model_client.aclose)
            if isinstance(self.referee, StockfishReferee):
                closing.push_async_callback(self.referee.aclose)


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


def game_worker(
    settings: Settings, dependencies: AppDependencies, repositories: SqlRepositories | None
) -> GameWorker | None:
    """The worker that plays queued Games, if there is a database and a Model to play them with."""
    if dependencies.database is None or repositories is None or dependencies.model_client is None:
        return None
    evaluator = (
        None
        if dependencies.referee is None
        else GameEvaluator(
            repositories.games, repositories.evaluations, dependencies.referee, now=utc_now
        )
    )
    return GameWorker(
        repositories.games,
        model_client=dependencies.model_client,
        tool_server=dependencies.tool_server,
        now=utc_now,
        poll_interval_seconds=settings.game_poll_interval_seconds,
        request_context=bound_request_id,
        evaluator=evaluator,
        referee_settings=dependencies.referee_settings,
        queue=repositories.queue,
        spending_guard=spending_guard(settings, repositories)
        if dependencies.spending_caps
        else None,
        polled=dependencies.worker_polled,
        lock=SqlWorkerLock(dependencies.database),
    )


def spending_guard(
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


def utc_now() -> datetime:
    return datetime.now(UTC)
