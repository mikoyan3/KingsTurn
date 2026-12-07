"""The Game queue (#26): queue Game pairs, read the queue status, stop after the current Game."""

from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, Field

from kingsturn.adapters.http.games import GameCreatedResponse, _configuration, _game_repository
from kingsturn.application.game_queue import CannotSchedule, NoSuchExperiment, queue_game_pairs
from kingsturn.application.ports.games import GameQueue, QueueStatus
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

    @classmethod
    def of(cls, queue_status: QueueStatus) -> "QueueStatusResponse":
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
        )


def _queue(request: Request) -> GameQueue:
    """The Game queue the app was built with, or 503 without a database (see main.py)."""
    queue: GameQueue | None = request.app.state.game_queue
    if queue is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "No database is configured.")
    return queue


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


@router.get("/queue")
def queue_status(request: Request) -> QueueStatusResponse:
    """The running Game, how many Games wait, the spend so far, and whether the queue stops."""
    return QueueStatusResponse.of(_queue(request).queue_status())


@router.post("/queue/stop-after-current")
def stop_after_current(request: Request) -> QueueStatusResponse:
    """Let the running Game finish, then play no further Game until the queue is resumed.

    Queued Games stay queued. Stored, so it holds across restarts of the API.
    """
    queue = _queue(request)
    queue.stop_after_current()
    return QueueStatusResponse.of(queue.queue_status())


@router.post("/queue/resume")
def resume(request: Request) -> QueueStatusResponse:
    """Play queued Games again, oldest first."""
    queue = _queue(request)
    queue.resume()
    return QueueStatusResponse.of(queue.queue_status())
