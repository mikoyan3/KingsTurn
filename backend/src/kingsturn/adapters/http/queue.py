"""The Game queue (#26): queue Game pairs, read the queue status, stop after the current Game."""

from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, status
from pydantic import BaseModel, Field

from kingsturn.adapters.http import problems
from kingsturn.adapters.http.dependencies import (
    ClockDep,
    ConfigurationDep,
    GamesDep,
    OptionalSpendingGuardDep,
    QueueDep,
    SeedSourceDep,
    SpendingGuardDep,
)
from kingsturn.adapters.http.game_responses import GameCreatedResponse
from kingsturn.adapters.http.idempotency import IdempotencyKeyHeader
from kingsturn.adapters.http.problems import problem_responses
from kingsturn.application.game_queue import plan_game_pairs, queue_game_pairs
from kingsturn.application.ports.games import GameQueue, QueueStatus
from kingsturn.application.spending_guard import SpendEstimate, SpendingGuard
from kingsturn.domain.games import GameStatus

router = APIRouter(tags=["queue"])

_SCHEDULING = (
    problems.NO_SUCH_EXPERIMENT,
    problems.AGENT_NOT_IN_EXPERIMENT,
    problems.CANNOT_SCHEDULE,
    problems.NO_DATABASE,
)
_SCHEDULING_PROBLEMS = problem_responses(*_SCHEDULING)
_QUEUEING_PROBLEMS = problem_responses(*_SCHEDULING, problems.IDEMPOTENCY_KEY_REUSED)
_QUEUE_PROBLEMS = problem_responses(problems.NO_DATABASE)

MAX_PAIRS = 50
"""The most Game pairs per pairing one request may queue: a guard against a typo, not a budget."""
MAX_AGENTS = 16
"""The most Agents one request may name, and the most an Experiment may include: 120 pairings, far
above any planned Experiment (#152)."""


class QueueGamePairsRequest(BaseModel):
    """How many Game pairs to queue, and among which Agents of the Experiment."""

    pairs: int = Field(ge=1, le=MAX_PAIRS, description="Game pairs per pairing of two Agents.")
    agent_ids: list[UUID] | None = Field(
        default=None,
        max_length=MAX_AGENTS,
        description=f"At least two Agents of the Experiment, each once, at most {MAX_AGENTS}. "
        "Every pairing of them gets ``pairs`` Game pairs, pairings in the order the Agents are "
        "given. Omitted: every Agent of the Experiment (a round-robin).",
    )


class QueuedGamesResponse(BaseModel):
    """The queued Games, in the order the worker will play them."""

    games: list[GameCreatedResponse]


class RunningGameResponse(BaseModel):
    """The Game being played."""

    id: UUID
    white_agent: str = Field(description="The White Agent's name.")
    black_agent: str = Field(description="The Black Agent's name.")


class QueueStatusResponse(BaseModel):
    """The Game queue at a glance, as the app's status line shows it."""

    running: RunningGameResponse | None = Field(description="``null`` when no Game is running.")
    queued: int = Field(description="Games waiting to be played.")
    spend_usd: Decimal = Field(
        description="USD of every priced model call stored so far, across all Games (a decimal "
        "string). Unpriced calls add nothing, and the Turn being played is not yet counted."
    )
    stop_requested: bool = Field(
        description="The worker claims no further Game once the running one is over."
    )
    held_reason: str | None = Field(
        description="Why the next queued Game does not start: it could break the Experiment's or "
        "the global Spending cap. ``null`` when nothing holds the queue. The Games behind it wait "
        "too, so the queue order is kept."
    )

    @classmethod
    def of(cls, queue_status: QueueStatus, held_reason: str | None) -> "QueueStatusResponse":
        running = queue_status.running
        return cls(
            running=None
            if running is None
            else RunningGameResponse(
                id=running.game_id, white_agent=running.white_name, black_agent=running.black_name
            ),
            queued=queue_status.queued,
            spend_usd=queue_status.spend_usd,
            stop_requested=queue_status.stop_requested,
            held_reason=held_reason,
        )


def _status(queue: GameQueue, guard: SpendingGuard | None) -> QueueStatusResponse:
    held_reason = None if guard is None else guard.held_reason()
    return QueueStatusResponse.of(queue.queue_status(), held_reason)


@router.post(
    "/experiments/{experiment_id}/game-pairs",
    status_code=status.HTTP_201_CREATED,
    responses=_QUEUEING_PROBLEMS,
)
def queue_pairs(
    experiment_id: UUID,
    body: QueueGamePairsRequest,
    configuration: ConfigurationDep,
    games: GamesDep,
    seed: SeedSourceDep,
    now: ClockDep,
    idempotency_key: IdempotencyKeyHeader = None,
) -> QueuedGamesResponse:
    """Queue Game pairs among Agents of an Experiment and return at once.

    Pair ``i`` of a pairing starts from position ``i`` of the Experiment's Opening suite and is
    played twice, colours swapped. Each Game gets its own sampling seed. The Games are played one
    at a time, in the order returned, after every Game already queued.
    """
    game_ids = queue_game_pairs(
        configuration,
        games,
        experiment_id=experiment_id,
        agent_ids=body.agent_ids,
        pairs=body.pairs,
        queued_at=now(),
        seed=seed,
        idempotency_key=idempotency_key,
    )
    return QueuedGamesResponse(
        games=[GameCreatedResponse(id=game_id, status=GameStatus.QUEUED) for game_id in game_ids]
    )


_MICRO_DOLLAR = Decimal("0.000001")


class SpendEstimateResponse(BaseModel):
    """What the planned Game pairs are estimated to cost, against the spend so far and the caps.

    Amounts are USD decimal strings. The estimate is deliberately high: each Game is priced from
    the Agents' measured cost per Turn x 1.5 where they have played, else from a typical Turn
    (3 model calls of 6,000 input tokens and the Harness's output-token limit), 60 Turns a side.
    """

    games: int = Field(description="How many Games the request would queue.")
    estimate_usd: Decimal | None = Field(
        description="Their estimated cost, to the micro-dollar. ``null`` when a Model has no "
        "price in the Price table: such Games are never started."
    )
    price_table_version: str = Field(description="The Price table the estimate priced with.")
    experiment_spend_usd: Decimal = Field(description="Spent so far in this Experiment.")
    experiment_cap_usd: Decimal = Field(description="The Experiment's Spending cap.")
    global_spend_usd: Decimal = Field(description="Spent so far across all Games.")
    global_cap_usd: Decimal = Field(description="The global Spending cap.")
    within_caps: bool = Field(
        description="Whether the spend so far plus the estimate stays within both caps. If not, "
        "the worker holds the queue before the Game that would break a cap."
    )

    @classmethod
    def of(cls, estimate: SpendEstimate) -> "SpendEstimateResponse":
        return cls(
            games=estimate.games,
            estimate_usd=None
            if estimate.estimate_usd is None
            else estimate.estimate_usd.quantize(_MICRO_DOLLAR),
            price_table_version=estimate.price_table_version,
            experiment_spend_usd=estimate.experiment_spend_usd,
            experiment_cap_usd=estimate.experiment_cap_usd,
            global_spend_usd=estimate.global_spend_usd,
            global_cap_usd=estimate.global_cap_usd,
            within_caps=estimate.within_caps,
        )


@router.post("/experiments/{experiment_id}/game-pairs/estimate", responses=_SCHEDULING_PROBLEMS)
def estimate_pairs(
    experiment_id: UUID,
    body: QueueGamePairsRequest,
    guard: SpendingGuardDep,
    configuration: ConfigurationDep,
) -> SpendEstimateResponse:
    """Estimate what queueing these Game pairs would cost, before queueing anything (#27).

    Takes the same body as ``POST /api/experiments/{id}/game-pairs`` and plans the same Games.
    """
    experiment, planned = plan_game_pairs(
        configuration,
        experiment_id=experiment_id,
        agent_ids=body.agent_ids,
        pairs=body.pairs,
    )
    return SpendEstimateResponse.of(guard.estimate(experiment, planned))


@router.get("/queue", responses=_QUEUE_PROBLEMS)
def queue_status(queue: QueueDep, guard: OptionalSpendingGuardDep) -> QueueStatusResponse:
    """The running Game, how many Games wait, the spend so far, and whether the queue stops."""
    return _status(queue, guard)


@router.post("/queue/stop-after-current", responses=_QUEUE_PROBLEMS)
def stop_after_current(queue: QueueDep, guard: OptionalSpendingGuardDep) -> QueueStatusResponse:
    """Let the running Game finish, then play no further Game until the queue is resumed.

    Queued Games stay queued. Stored, so it holds across restarts of the API.
    """
    queue.stop_after_current()
    return _status(queue, guard)


@router.post("/queue/resume", responses=_QUEUE_PROBLEMS)
def resume(queue: QueueDep, guard: OptionalSpendingGuardDep) -> QueueStatusResponse:
    """Play queued Games again, oldest first."""
    queue.resume()
    return _status(queue, guard)
