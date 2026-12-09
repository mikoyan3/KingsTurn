"""The Referee's Evaluations of a Game: evaluate it again, and read every Evaluation set (#125)."""

from datetime import datetime
from uuid import UUID

from anyio import to_thread
from fastapi import APIRouter, Request, Response, status
from pydantic import BaseModel, Field

from kingsturn.adapters.http import problems
from kingsturn.adapters.http.dependencies import ClockDep, EvaluationsDep, GamesDep, RefereeDep
from kingsturn.adapters.http.pages import CursorQuery, LimitQuery, fetch_size, page
from kingsturn.adapters.http.problems import problem_responses
from kingsturn.application.game_evaluation import GameEvaluator
from kingsturn.application.ports.games import NoSuchGame
from kingsturn.domain.evaluations import EvaluatedMove, GameEvaluation
from kingsturn.domain.move_quality import Evaluation, MoveClass, MoveQualityTotals
from kingsturn.domain.referee import REFEREE_SETTINGS_V1, RefereeSettings

router = APIRouter(tags=["evaluations"])


class EvaluateRequest(BaseModel):
    """The search limits for a new Evaluation set. One thread and two lines are always used."""

    nodes: int = Field(
        default=REFEREE_SETTINGS_V1.nodes,
        ge=1_000,
        le=100_000_000,
        description="Nodes per position.",
    )
    hash_mb: int = Field(
        default=REFEREE_SETTINGS_V1.hash_mb, ge=1, le=1024, description="Hash table size in MB."
    )


class RefereeSettingsResponse(BaseModel):
    """The Referee settings an Evaluation set was made with."""

    nodes: int
    hash_mb: int
    threads: int
    multipv: int


class PositionEvaluationResponse(BaseModel):
    """An Evaluation: centipawns, or moves to mate (0: checkmated), from the stated side's view."""

    centipawns: int | None
    mate: int | None

    @classmethod
    def of(cls, evaluation: Evaluation) -> "PositionEvaluationResponse":
        return cls(centipawns=evaluation.centipawns, mate=evaluation.mate)


class EvaluatedMoveResponse(BaseModel):
    """One Move judged by the Referee.

    ``best_evaluation`` and ``second_evaluation`` are the Referee's two lines before the Move, from
    the mover's view (``second_*`` is ``null`` with one legal move). ``evaluation_after`` is from
    the opponent's view. Winning chances (-1 to +1) are from the mover's view; ``loss`` is their
    drop.

    ``best_score``, ``second_score`` and ``score_after`` are the same values under their old names,
    deprecated: the API still sends them until the web app reads the new names (#169 to #171).
    """

    ply: int
    color: str
    move_uci: str
    move_class: MoveClass
    best_move_uci: str
    best_score: PositionEvaluationResponse = Field(deprecated="Read best_evaluation instead.")
    second_move_uci: str | None
    second_score: PositionEvaluationResponse | None = Field(
        deprecated="Read second_evaluation instead."
    )
    score_after: PositionEvaluationResponse = Field(deprecated="Read evaluation_after instead.")
    best_evaluation: PositionEvaluationResponse
    second_evaluation: PositionEvaluationResponse | None
    evaluation_after: PositionEvaluationResponse
    winning_chances_before: float
    winning_chances_after: float
    loss: float
    centipawn_loss: int
    accuracy: float

    @classmethod
    def of(cls, move: EvaluatedMove) -> "EvaluatedMoveResponse":
        judgement = move.judgement
        best = PositionEvaluationResponse.of(move.best_evaluation)
        second = (
            None
            if move.second_evaluation is None
            else PositionEvaluationResponse.of(move.second_evaluation)
        )
        after = PositionEvaluationResponse.of(move.evaluation_after)
        return cls(
            ply=move.ply,
            color=move.color,
            move_uci=move.move_uci,
            move_class=judgement.move_class,
            best_move_uci=move.best_move_uci,
            best_score=best,
            second_move_uci=move.second_move_uci,
            second_score=second,
            score_after=after,
            best_evaluation=best,
            second_evaluation=second,
            evaluation_after=after,
            winning_chances_before=judgement.winning_chances_before,
            winning_chances_after=judgement.winning_chances_after,
            loss=judgement.loss,
            centipawn_loss=judgement.centipawn_loss,
            accuracy=judgement.accuracy,
        )


class TotalsResponse(BaseModel):
    """Totals over a side's Moves or the Game's: mean Accuracy, average centipawn loss, classes."""

    moves: int
    accuracy: float | None
    average_centipawn_loss: float | None
    class_counts: dict[MoveClass, int]

    @classmethod
    def of(cls, totals: MoveQualityTotals) -> "TotalsResponse":
        return cls(
            moves=totals.moves,
            accuracy=totals.accuracy,
            average_centipawn_loss=totals.average_centipawn_loss,
            class_counts=dict(totals.class_counts),
        )


class EvaluationTotalsResponse(BaseModel):
    white: TotalsResponse
    black: TotalsResponse
    game: TotalsResponse


class EvaluationResponse(BaseModel):
    """One Evaluation set of a Game: the Engine, its settings, every judged Move and the totals."""

    id: UUID
    game_id: UUID
    engine: str
    settings: RefereeSettingsResponse
    metric_definitions_version: str
    evaluated_at: datetime
    totals: EvaluationTotalsResponse
    moves: list[EvaluatedMoveResponse]

    @classmethod
    def of(cls, evaluation: GameEvaluation) -> "EvaluationResponse":
        settings = evaluation.settings
        return cls(
            id=evaluation.id,
            game_id=evaluation.game_id,
            engine=evaluation.engine,
            settings=RefereeSettingsResponse(
                nodes=settings.nodes,
                hash_mb=settings.hash_mb,
                threads=settings.threads,
                multipv=settings.multipv,
            ),
            metric_definitions_version=evaluation.metric_definitions_version,
            evaluated_at=evaluation.evaluated_at,
            totals=EvaluationTotalsResponse(
                white=TotalsResponse.of(evaluation.totals(True)),
                black=TotalsResponse.of(evaluation.totals(False)),
                game=TotalsResponse.of(evaluation.totals()),
            ),
            moves=[EvaluatedMoveResponse.of(move) for move in evaluation.moves],
        )


@router.post(
    "/games/{game_id}/evaluations",
    status_code=status.HTTP_201_CREATED,
    responses=problem_responses(
        problems.NO_SUCH_GAME,
        problems.GAME_NOT_FINISHED,
        problems.NO_DATABASE,
        problems.NO_REFEREE,
    ),
)
async def evaluate_game(
    game_id: UUID,
    games: GamesDep,
    evaluations: EvaluationsDep,
    referee: RefereeDep,
    now: ClockDep,
    body: EvaluateRequest | None = None,
) -> EvaluationResponse:
    """Evaluate a finished Game with the Referee and store the result as a new Evaluation set.

    Every finished Game is evaluated once by the worker with Referee settings v1. This adds another
    set, e.g. with more nodes; earlier sets are never changed. The search runs during the request
    (about a second per position at 1,000,000 nodes). 404 for an unknown Game, 409 for one that is
    not finished, 503 without a Referee.
    """
    body = body or EvaluateRequest()
    # Async for the Referee's search; the synchronous repository runs in a worker thread, so the
    # event loop the Game worker shares is never blocked by the database (#148).
    # A light query (audit API-4): the Game's Turns are read only to evaluate a Game that exists.
    if await to_thread.run_sync(games.game_status, game_id) is None:
        raise NoSuchGame(game_id)
    evaluator = GameEvaluator(games, evaluations, referee, now=now)
    settings = RefereeSettings(nodes=body.nodes, hash_mb=body.hash_mb)
    # ``GameNotEvaluable`` (not finished) answers 409 ``game_not_finished`` (``problems.py``).
    evaluation = await evaluator.evaluate(game_id, settings)
    return EvaluationResponse.of(evaluation)


@router.get(
    "/games/{game_id}/evaluations",
    responses=problem_responses(
        problems.NO_SUCH_GAME, problems.INVALID_CURSOR, problems.NO_DATABASE
    ),
)
def list_evaluations(
    game_id: UUID,
    games: GamesDep,
    evaluations: EvaluationsDep,
    request: Request,
    response: Response,
    limit: LimitQuery = None,
    cursor: CursorQuery = None,
) -> list[EvaluationResponse]:
    """The Evaluation sets of a Game, oldest first (empty while none was made).

    Every one without ``limit``; with it, a page, and a ``Link`` header to the next (ADR-0031).
    """
    if games.game_status(game_id) is None:
        raise NoSuchGame(game_id)
    sets = page(
        evaluations.evaluations(game_id, after=cursor, limit=fetch_size(limit)),
        limit,
        id_of=lambda evaluation: evaluation.id,
        request=request,
        response=response,
    )
    return [EvaluationResponse.of(evaluation) for evaluation in sets]
