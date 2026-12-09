"""Experiments and Games: list the configuration, start a Game, read a Game with its trace.

The response models are in ``game_responses.py``.
"""

from uuid import UUID

from fastapi import APIRouter, Request, Response, status
from pydantic import BaseModel

from kingsturn.adapters.http import problems
from kingsturn.adapters.http.dependencies import (
    ClockDep,
    ConfigurationDep,
    GamesDep,
    ModelClientDep,
    SeedSourceDep,
)
from kingsturn.adapters.http.game_responses import (
    AgentResponse,
    ExperimentResponse,
    GameCreatedResponse,
    GameResponse,
)
from kingsturn.adapters.http.idempotency import IdempotencyKeyHeader
from kingsturn.adapters.http.pages import CursorQuery, LimitQuery, fetch_size, page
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


@router.get(
    "/experiments", responses=problem_responses(problems.INVALID_CURSOR, problems.NO_DATABASE)
)
def list_experiments(
    configuration: ConfigurationDep,
    request: Request,
    response: Response,
    limit: LimitQuery = None,
    cursor: CursorQuery = None,
) -> list[ExperimentResponse]:
    """The Experiments with their Agents and Harness versions, oldest first.

    Every one without ``limit``; with it, a page, and a ``Link`` header to the next (ADR-0031).
    """
    experiments = page(
        configuration.list_experiments(after=cursor, limit=fetch_size(limit)),
        limit,
        id_of=lambda experiment: experiment.id,
        request=request,
        response=response,
    )
    return [
        ExperimentResponse(
            id=experiment.id,
            name=experiment.name,
            opening_suite=experiment.opening_suite,
            spending_cap_usd=experiment.spending_cap_usd,
            agents=[AgentResponse.of(agent) for agent in experiment.agents],
        )
        for experiment in experiments
    ]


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
    internal error while a Turn is played, aborts it without a result.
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


@router.get(
    "/games/{game_id}", responses=problem_responses(problems.NO_SUCH_GAME, problems.NO_DATABASE)
)
def get_game(game_id: UUID, games: GamesDep) -> GameResponse:
    """A Game with its result, PGN and every Turn's full trace.

    Costs (USD, decimal strings): each model call has ``cost_usd`` and ``price_table_version``,
    each Turn a total, and the Game a total. A total is ``null`` if any model call it covers is
    unpriced. Price table v1 is unverified (docs/thesis/experiments.md).
    """
    game = games.read_game(game_id)
    if game is None:
        raise NoSuchGame(game_id)
    return GameResponse.of(game)
