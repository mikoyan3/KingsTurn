"""Games: start a Game, read a Game with its trace. Experiments are in ``experiments.py``.

The Game response models are in ``game_responses.py``.
"""

from uuid import UUID

from fastapi import APIRouter, status
from pydantic import BaseModel, Field

from kingsturn.adapters.http import problems
from kingsturn.adapters.http.dependencies import (
    ClockDep,
    ConfigurationDep,
    ExperimentsDep,
    GamesDep,
    LineupDep,
    ModelClientDep,
    SeedSourceDep,
)
from kingsturn.adapters.http.experiments import GameSummaryResponse
from kingsturn.adapters.http.game_responses import GameCreatedResponse, GameResponse
from kingsturn.adapters.http.idempotency import IdempotencyKeyHeader
from kingsturn.adapters.http.problems import problem_responses
from kingsturn.application.game_queue import queue_single_game
from kingsturn.application.ports.games import NoSuchGame
from kingsturn.domain.games import GameStatus

router = APIRouter(tags=["games"])


class StartGameRequest(BaseModel):
    """Who plays whom. Both Agents must belong to the Experiment; they may be the same Agent."""

    experiment_id: UUID
    white_agent_id: UUID
    black_agent_id: UUID


# A plain ``def``: FastAPI runs it in its threadpool, so its synchronous database work never blocks
# the event loop the Game worker shares (#148).
@router.post(
    "/games",
    status_code=status.HTTP_201_CREATED,
    responses=problem_responses(
        problems.NO_SUCH_EXPERIMENT,
        problems.NO_SUCH_AGENT,
        problems.AGENT_NOT_IN_EXPERIMENT,
        problems.IDEMPOTENCY_KEY_REUSED,
        problems.NO_DATABASE,
        problems.NO_MODEL_CLIENT,
    ),
)
def start_game(
    body: StartGameRequest,
    configuration: ConfigurationDep,
    _model_client: ModelClientDep,
    games: GamesDep,
    seed: SeedSourceDep,
    now: ClockDep,
    idempotency_key: IdempotencyKeyHeader = None,
) -> GameCreatedResponse:
    """Queue a Game between two Agents of an Experiment and return at once.

    The Game is recorded as ``queued``; a background worker in the API process plays queued Games
    one at a time (``queued``, ``running``, then ``finished`` or ``aborted``). Every Turn is stored
    as it ends, so ``GET /api/games/{id}`` shows the Game's progress while it runs. A Turn
    forfeited by exceeding its Turn budget loses the Game; a Provider that stays unavailable, or an
    internal error before a Turn is decided, aborts it without a result.
    """
    # ``queue_single_game`` raises the Experiment's and Agents' rules, which ``problems.py`` maps.
    game_id = queue_single_game(
        configuration,
        games,
        experiment_id=body.experiment_id,
        white_agent_id=body.white_agent_id,
        black_agent_id=body.black_agent_id,
        queued_at=now(),
        seed=seed,
        idempotency_key=idempotency_key,
    )
    return GameCreatedResponse(id=game_id, status=GameStatus.QUEUED)


class LatestGameResponse(BaseModel):
    """The most recently finished Game, if there is one."""

    game: GameSummaryResponse | None = Field(description="``null`` while no Game has finished.")


# Declared before ``/games/{game_id}``, which would otherwise read "latest" as a Game's id.
@router.get("/games/latest", responses=problem_responses(problems.NO_DATABASE))
def get_latest_game(experiments: ExperimentsDep, lineup: LineupDep) -> LatestGameResponse:
    """The most recently finished Game over all Experiments: Home's latest result (#214).

    An aborted Game has no result, so it does not count. The running Game is in ``GET /api/queue``.
    """
    latest = experiments.latest_finished_game()
    return LatestGameResponse(
        game=None if latest is None else GameSummaryResponse.of(latest, lineup)
    )


@router.get(
    "/games/{game_id}", responses=problem_responses(problems.NO_SUCH_GAME, problems.NO_DATABASE)
)
def get_game(game_id: UUID, games: GamesDep, lineup: LineupDep) -> GameResponse:
    """A Game with its result, PGN and every Turn's full trace.

    Costs (USD, decimal strings): each model call has ``cost_usd`` and ``price_table_version``,
    each Turn a total, and the Game a total. A total is ``null`` if any model call it covers is
    unpriced. The versions are documented in docs/thesis/experiments.md.
    """
    game = games.read_game(game_id)
    if game is None:
        raise NoSuchGame(game_id)
    return GameResponse.of(game, lineup)
