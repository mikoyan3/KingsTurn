"""The Referee's Evaluations of a Game: evaluate it again, and read every Evaluation set (#125)."""

from datetime import datetime
from uuid import UUID

from anyio import to_thread
from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, Field

from kingsturn.application.game_evaluation import GameEvaluator, GameNotEvaluable
from kingsturn.application.ports.evaluations import EvaluationRepository
from kingsturn.application.ports.games import GameRepository
from kingsturn.domain.evaluations import EvaluatedMove, GameEvaluation
from kingsturn.domain.move_quality import MoveClass, MoveQualityTotals, Score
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


class ScoreResponse(BaseModel):
    """An Evaluation: centipawns, or moves to mate (0: checkmated), from the stated side's view."""

    centipawns: int | None
    mate: int | None

    @classmethod
    def of(cls, score: Score) -> "ScoreResponse":
        return cls(centipawns=score.centipawns, mate=score.mate)


class EvaluatedMoveResponse(BaseModel):
    """One Move judged by the Referee.

    ``best_score`` and ``second_score`` are the Referee's two lines before the Move, from the
    mover's view (``second_*`` is ``null`` with one legal move). ``score_after`` is from the
    opponent's view. Winning chances (-1 to +1) are from the mover's view; ``loss`` is their drop.
    """

    ply: int
    color: str
    move_uci: str
    move_class: MoveClass
    best_move_uci: str
    best_score: ScoreResponse
    second_move_uci: str | None
    second_score: ScoreResponse | None
    score_after: ScoreResponse
    winning_chances_before: float
    winning_chances_after: float
    loss: float
    centipawn_loss: int
    accuracy: float

    @classmethod
    def of(cls, move: EvaluatedMove) -> "EvaluatedMoveResponse":
        judgement = move.judgement
        return cls(
            ply=move.ply,
            color=move.color,
            move_uci=move.move_uci,
            move_class=judgement.move_class,
            best_move_uci=move.best_move_uci,
            best_score=ScoreResponse.of(move.best_score),
            second_move_uci=move.second_move_uci,
            second_score=None if move.second_score is None else ScoreResponse.of(move.second_score),
            score_after=ScoreResponse.of(move.score_after),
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


def _repositories(request: Request) -> tuple[GameRepository, EvaluationRepository]:
    games = request.app.state.game_repository
    evaluations = request.app.state.evaluation_repository
    if games is None or evaluations is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "No database is configured.")
    return games, evaluations


@router.post("/games/{game_id}/evaluations", status_code=status.HTTP_201_CREATED)
async def evaluate_game(
    game_id: UUID, request: Request, body: EvaluateRequest | None = None
) -> EvaluationResponse:
    """Evaluate a finished Game with the Referee and store the result as a new Evaluation set.

    Every finished Game is evaluated once by the worker with Referee settings v1. This adds another
    set, e.g. with more nodes; earlier sets are never changed. The search runs during the request
    (about a second per position at 1,000,000 nodes). 404 for an unknown Game, 409 for one that is
    not finished, 503 without a Referee.
    """
    games, evaluations = _repositories(request)
    referee = request.app.state.dependencies.referee
    if referee is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "No Referee is configured.")
    body = body or EvaluateRequest()
    # Async for the Referee's search; the synchronous repository runs in a worker thread, so the
    # event loop the Game worker shares is never blocked by the database (#148).
    if await to_thread.run_sync(games.read_game, game_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such Game.")
    evaluator = GameEvaluator(games, evaluations, referee, now=request.app.state.now)
    settings = RefereeSettings(nodes=body.nodes, hash_mb=body.hash_mb)
    try:
        evaluation = await evaluator.evaluate(game_id, settings)
    except GameNotEvaluable as error:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Only a finished Game is evaluated."
        ) from error
    return EvaluationResponse.of(evaluation)


@router.get("/games/{game_id}/evaluations")
def list_evaluations(game_id: UUID, request: Request) -> list[EvaluationResponse]:
    """Every Evaluation set of a Game, oldest first (empty while none was made)."""
    games, evaluations = _repositories(request)
    if games.read_game(game_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such Game.")
    return [EvaluationResponse.of(evaluation) for evaluation in evaluations.evaluations(game_id)]
