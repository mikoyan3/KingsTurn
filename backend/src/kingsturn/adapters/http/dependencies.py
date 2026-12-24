"""What every route is given: its repositories, the clock, the Model client (audit PY-11, ARCH-1).

``main.py`` sets these up once and leaves them on ``app.state``; this module is the only reader of
``app.state``. A route asks for what it needs through the ``Annotated`` aliases below, so its
signature says what it depends on, and a test swaps any one of them with
``app.dependency_overrides[<provider>]``.

A repository the app was built without raises ``NoDatabase``, a missing Model client or Referee
``NoModelClient`` or ``NoReferee`` (503 ``no_database`` and so on, ``problems.py``): the route never
sees ``None``.
"""

from typing import Annotated

from fastapi import Depends, Request

from kingsturn.adapters.persistence.database import Database
from kingsturn.application.game_queue import SeedSource
from kingsturn.application.ports.clock import Clock
from kingsturn.application.ports.evaluations import EvaluationRepository
from kingsturn.application.ports.experiment_results import ResultsRepository
from kingsturn.application.ports.experiments import ExperimentRepository
from kingsturn.application.ports.games import ConfigurationRepository, GameQueue, GameRepository
from kingsturn.application.ports.harness_versions import HarnessVersionRepository
from kingsturn.application.ports.model_client import ModelClient
from kingsturn.application.ports.referee import Referee
from kingsturn.application.ports.spending import SpendBreakdownRepository
from kingsturn.application.ports.tools import ToolServer
from kingsturn.application.spending_guard import SpendingGuard
from kingsturn.config import Settings
from kingsturn.domain.lineup import LineupModel
from kingsturn.domain.pricing import PriceTable


class NoDatabase(Exception):
    """The app was built without a database."""


class NoModelClient(Exception):
    """The app was built without a Model client."""


class NoReferee(Exception):
    """The app was built without a Referee."""


def _from_database[T](held: T | None) -> T:
    """What ``main.py`` built over the database; raises ``NoDatabase`` when it built without one."""
    if held is None:
        raise NoDatabase
    return held


def configuration_repository(request: Request) -> ConfigurationRepository:
    """The Experiments, Agents and Harness versions; 503 without a database."""
    configuration: ConfigurationRepository | None = request.app.state.configuration_repository
    return _from_database(configuration)


def results_repository(request: Request) -> ResultsRepository:
    """What an Experiment's results are computed from (#31); 503 without a database."""
    results: ResultsRepository | None = request.app.state.results_repository
    return _from_database(results)


def spend_breakdown_repository(request: Request) -> SpendBreakdownRepository:
    """The stored model calls' cost by Model, Agent and Game (#33); 503 without a database."""
    spend: SpendBreakdownRepository | None = request.app.state.spend_breakdown
    return _from_database(spend)


def experiment_repository(request: Request) -> ExperimentRepository:
    """Stores new Experiments with their Agents (#30); 503 without a database."""
    experiments: ExperimentRepository | None = request.app.state.experiments
    return _from_database(experiments)


def game_repository(request: Request) -> GameRepository:
    """The Games and their Turns; 503 without a database."""
    games: GameRepository | None = request.app.state.game_repository
    return _from_database(games)


def evaluation_repository(request: Request) -> EvaluationRepository:
    """The Referee's Evaluation sets; 503 without a database."""
    evaluations: EvaluationRepository | None = request.app.state.evaluation_repository
    return _from_database(evaluations)


def game_queue(request: Request) -> GameQueue:
    """The Game queue's status and its stop flag; 503 without a database."""
    queue: GameQueue | None = request.app.state.game_queue
    return _from_database(queue)


def harness_version_repository(request: Request) -> HarnessVersionRepository:
    """The Harness versions with their lineage; 503 without a database."""
    versions: HarnessVersionRepository | None = request.app.state.harness_versions
    return _from_database(versions)


def spending_guard(request: Request) -> SpendingGuard:
    """The Spending caps' reads and estimate (#27); 503 without a database."""
    guard: SpendingGuard | None = request.app.state.spending_guard
    return _from_database(guard)


def optional_spending_guard(request: Request) -> SpendingGuard | None:
    """The Spending caps' reads, or ``None`` without a database (the queue status still answers)."""
    guard: SpendingGuard | None = request.app.state.spending_guard
    return guard


def clock(request: Request) -> Clock:
    """The time every timestamp a route writes comes from."""
    now: Clock = request.app.state.now
    return now


def model_client(request: Request) -> ModelClient:
    """The Model client the worker plays Games with; 503 if none is configured."""
    client: ModelClient | None = request.app.state.dependencies.model_client
    if client is None:
        raise NoModelClient
    return client


def referee(request: Request) -> Referee:
    """The engine that evaluates finished Games; 503 if none is configured."""
    configured: Referee | None = request.app.state.dependencies.referee
    if configured is None:
        raise NoReferee
    return configured


def tool_server(request: Request) -> ToolServer:
    """Serves the Turn's Tools; Harness previews open it as a Game would."""
    server: ToolServer = request.app.state.dependencies.tool_server
    return server


def seed_source(request: Request) -> SeedSource:
    """Draws each queued Game's sampling seed (#26)."""
    seeds: SeedSource = request.app.state.dependencies.seed_source
    return seeds


def lineup(request: Request) -> tuple[LineupModel, ...]:
    """The Model lineup: the Models screen lists it, Agents are named from it and a new
    Experiment picks its Models out of it (#29)."""
    models: tuple[LineupModel, ...] = request.app.state.dependencies.lineup
    return models


def price_table(request: Request) -> PriceTable:
    """The Price table the Models and Spending screens show: the current one in production, which
    is also the one the Agent loop prices model calls with (it takes ``CURRENT_PRICE_TABLE``
    itself)."""
    table: PriceTable = request.app.state.dependencies.price_table
    return table


def settings(request: Request) -> Settings:
    """The settings the app was built with."""
    built: Settings = request.app.state.settings
    return built


def database(request: Request) -> Database | None:
    """The database, for its health only; ``None`` when none is configured."""
    configured: Database | None = request.app.state.dependencies.database
    return configured


type ConfigurationDep = Annotated[ConfigurationRepository, Depends(configuration_repository)]
type ExperimentsDep = Annotated[ExperimentRepository, Depends(experiment_repository)]
type ResultsDep = Annotated[ResultsRepository, Depends(results_repository)]
type SpendBreakdownDep = Annotated[SpendBreakdownRepository, Depends(spend_breakdown_repository)]
type GamesDep = Annotated[GameRepository, Depends(game_repository)]
type EvaluationsDep = Annotated[EvaluationRepository, Depends(evaluation_repository)]
type QueueDep = Annotated[GameQueue, Depends(game_queue)]
type HarnessVersionsDep = Annotated[HarnessVersionRepository, Depends(harness_version_repository)]
type SpendingGuardDep = Annotated[SpendingGuard, Depends(spending_guard)]
type OptionalSpendingGuardDep = Annotated[SpendingGuard | None, Depends(optional_spending_guard)]
type ClockDep = Annotated[Clock, Depends(clock)]
type ModelClientDep = Annotated[ModelClient, Depends(model_client)]
type RefereeDep = Annotated[Referee, Depends(referee)]
type ToolServerDep = Annotated[ToolServer, Depends(tool_server)]
type SeedSourceDep = Annotated[SeedSource, Depends(seed_source)]
type LineupDep = Annotated[tuple[LineupModel, ...], Depends(lineup)]
type PriceTableDep = Annotated[PriceTable, Depends(price_table)]
type SettingsDep = Annotated[Settings, Depends(settings)]
type DatabaseDep = Annotated[Database | None, Depends(database)]
