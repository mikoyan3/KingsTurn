"""The Evaluation repository port's SQL adapter (#125): the Referee's Evaluation sets of a Game."""

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories.pages import after_row
from kingsturn.adapters.persistence.tables import EvaluationRow, MoveEvaluationRow
from kingsturn.domain.evaluations import EvaluatedMove, EvaluationSet
from kingsturn.domain.move_quality import Evaluation, MoveClass, MoveJudgement
from kingsturn.domain.referee import RefereeSettings


class SqlEvaluationRepository:
    """Evaluation sets and their judged Moves in the database. Each method is one transaction."""

    def __init__(self, database: Database) -> None:
        self._sessions = database.sessions

    def add_evaluation(self, game_id: UUID, evaluation: EvaluationSet) -> None:
        """Insert a new Evaluation set of the Game with its judged Moves, in one transaction."""
        settings = evaluation.settings
        with self._sessions() as session, session.begin():
            session.add(
                EvaluationRow(
                    id=evaluation.id,
                    game_id=game_id,
                    engine=evaluation.engine,
                    nodes=settings.nodes,
                    hash_mb=settings.hash_mb,
                    threads=settings.threads,
                    multipv=settings.multipv,
                    metric_definitions_version=evaluation.metric_definitions_version,
                    evaluated_at=evaluation.evaluated_at,
                )
            )
            session.flush()
            session.add_all(_move_evaluation_row(evaluation.id, move) for move in evaluation.moves)

    def evaluations(
        self, game_id: UUID, *, after: UUID | None = None, limit: int | None = None
    ) -> list[EvaluationSet]:
        """The Game's Evaluation sets, oldest first, a page of them."""
        order = (EvaluationRow.evaluated_at, EvaluationRow.id)
        of_the_game = EvaluationRow.game_id == game_id
        with self._sessions() as session:
            statement = (
                select(EvaluationRow)
                .where(of_the_game)
                .order_by(*order)
                .limit(limit)
                .options(selectinload(EvaluationRow.moves))
            )
            if after is not None:
                statement = statement.where(
                    after_row(session, EvaluationRow.id, after, order, within=of_the_game)
                )
            return [_evaluation_set(row) for row in session.scalars(statement)]


def _move_evaluation_row(evaluation_id: UUID, move: EvaluatedMove) -> MoveEvaluationRow:
    judgement = move.judgement
    second = move.second_evaluation
    return MoveEvaluationRow(
        evaluation_id=evaluation_id,
        ply=move.ply,
        color=move.color,
        move_uci=move.move_uci,
        best_move_uci=move.best_move_uci,
        best_centipawns=move.best_evaluation.centipawns,
        best_mate=move.best_evaluation.mate,
        second_move_uci=move.second_move_uci,
        second_centipawns=None if second is None else second.centipawns,
        second_mate=None if second is None else second.mate,
        after_centipawns=move.evaluation_after.centipawns,
        after_mate=move.evaluation_after.mate,
        move_class=str(judgement.move_class),
        winning_chances_before=judgement.winning_chances_before,
        winning_chances_after=judgement.winning_chances_after,
        loss=judgement.loss,
        centipawn_loss=judgement.centipawn_loss,
        accuracy=judgement.accuracy,
    )


def _evaluation(centipawns: int | None, mate: int | None) -> Evaluation | None:
    if centipawns is None and mate is None:
        return None
    return Evaluation(centipawns=centipawns, mate=mate)


def _evaluation_set(row: EvaluationRow) -> EvaluationSet:
    return EvaluationSet(
        id=row.id,
        game_id=row.game_id,
        engine=row.engine,
        settings=RefereeSettings(
            nodes=row.nodes, hash_mb=row.hash_mb, threads=row.threads, multipv=row.multipv
        ),
        metric_definitions_version=row.metric_definitions_version,
        evaluated_at=row.evaluated_at,
        moves=tuple(_evaluated_move(move) for move in row.moves),
    )


def _evaluated_move(row: MoveEvaluationRow) -> EvaluatedMove:
    best = _evaluation(row.best_centipawns, row.best_mate)
    after = _evaluation(row.after_centipawns, row.after_mate)
    if best is None or after is None:
        raise ValueError(
            f"move_evaluations row {row.evaluation_id}/{row.ply} needs centipawns or mate for both "
            f"the best line and the position after it, got best={best} and after={after}"
        )
    return EvaluatedMove(
        ply=row.ply,
        color=row.color,
        move_uci=row.move_uci,
        best_move_uci=row.best_move_uci,
        best_evaluation=best,
        second_move_uci=row.second_move_uci,
        second_evaluation=_evaluation(row.second_centipawns, row.second_mate),
        evaluation_after=after,
        judgement=MoveJudgement(
            move_class=MoveClass(row.move_class),
            winning_chances_before=row.winning_chances_before,
            winning_chances_after=row.winning_chances_after,
            loss=row.loss,
            centipawn_loss=row.centipawn_loss,
            accuracy=row.accuracy,
        ),
    )
