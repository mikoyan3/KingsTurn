"""The Game queue (#26): queue Game pairs, read the queue status, stop after the current Game."""

from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, Field

from kingsturn.adapters.http.games import GameCreatedResponse, _configuration, _game_repository
from kingsturn.application.game_queue import (
    CannotSchedule,
    NoSuchExperiment,
    plan_game_pairs,
    queue_game_pairs,
)
from kingsturn.application.ports.games import GameQueue, QueueStatus
from kingsturn.application.spending_guard import SpendEstimate, SpendingGuard
from kingsturn.domain.games import GameStatus

router = APIRouter(tags=["queue"])

MAX_PAIRS = 50
"""The most Game pairs per pairing one request may queue: a guard against a typo, not a budget."""


class QueueGamePairsRequest(BaseModel):
    """How many Game pairs to queue, and among which Agents of the Experiment."""

    pairs: int = Field(ge=1, le=MAX_PAIRS, description="Game pairs per pairing of two Agents.")
    agent_ids: list[UUID] | None = Field(
        default=None,
        description="At least two Agents of the Experiment, each once. Every pairing of them gets "
        "``pairs`` Game pairs, pairings in the order the Agents are given. Omitted: every Agent of "
        "the Experiment (a round-robin).",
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


def _queue(request: Request) -> GameQueue:
    """The Game queue the app was built with, or 503 without a database (see main.py)."""
    queue: GameQueue | None = request.app.state.game_queue
    if queue is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "No database is configured.")
    return queue


def _status(request: Request, queue: GameQueue) -> QueueStatusResponse:
    guard: SpendingGuard | None = request.app.state.spending_guard
    held_reason = None if guard is None else guard.held_reason()
    return QueueStatusResponse.of(queue.queue_status(), held_reason)


@router.post("/experiments/{experiment_id}/game-pairs", status_code=status.HTTP_201_CREATED)
def queue_pairs(
    experiment_id: UUID, body: QueueGamePairsRequest, request: Request
) -> QueuedGamesResponse:
    """Queue Game pairs among Agents of an Experiment and return at once.

    Pair ``i`` of a pairing starts from position ``i`` of the Experiment's Opening suite and is
    played twice, colours swapped. Each Game gets its own sampling seed. The Games are played one
    at a time, in the order returned, after every Game already queued.
    """
    try:
        game_ids = queue_game_pairs(
            _configuration(request),
            _game_repository(request),
            experiment_id=experiment_id,
            agent_ids=body.agent_ids,
            pairs=body.pairs,
            queued_at=datetime.now(UTC),
            seed=request.app.state.dependencies.seed_source,
        )
    except NoSuchExperiment:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such Experiment.") from None
    except CannotSchedule as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error)) from None
    queued = str(GameStatus.QUEUED)
    return QueuedGamesResponse(
        games=[GameCreatedResponse(id=game_id, status=queued) for game_id in game_ids]
    )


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


_MICRO_DOLLAR = Decimal("0.000001")


@router.post("/experiments/{experiment_id}/game-pairs/estimate")
def estimate_pairs(
    experiment_id: UUID, body: QueueGamePairsRequest, request: Request
) -> SpendEstimateResponse:
    """Estimate what queueing these Game pairs would cost, before queueing anything (#27).

    Takes the same body as ``POST /api/experiments/{id}/game-pairs`` and plans the same Games.
    """
    guard: SpendingGuard | None = request.app.state.spending_guard
    if guard is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "No database is configured.")
    try:
        experiment, planned = plan_game_pairs(
            _configuration(request),
            experiment_id=experiment_id,
            agent_ids=body.agent_ids,
            pairs=body.pairs,
        )
    except NoSuchExperiment:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such Experiment.") from None
    except CannotSchedule as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error)) from None
    return SpendEstimateResponse.of(guard.estimate(experiment, planned))


@router.get("/queue")
def queue_status(request: Request) -> QueueStatusResponse:
    """The running Game, how many Games wait, the spend so far, and whether the queue stops."""
    return _status(request, _queue(request))


@router.post("/queue/stop-after-current")
def stop_after_current(request: Request) -> QueueStatusResponse:
    """Let the running Game finish, then play no further Game until the queue is resumed.

    Queued Games stay queued. Stored, so it holds across restarts of the API.
    """
    queue = _queue(request)
    queue.stop_after_current()
    return _status(request, queue)


@router.post("/queue/resume")
def resume(request: Request) -> QueueStatusResponse:
    """Play queued Games again, oldest first."""
    queue = _queue(request)
    queue.resume()
    return _status(request, queue)
