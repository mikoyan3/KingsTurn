"""The results port's SQL adapter (#31): an Experiment's finished Games and per-Agent sums.

Each sum is one grouped query over the Experiment's finished Games, so the number of queries does
not grow with the number of Games (API-4).
"""

from decimal import Decimal
from uuid import UUID

import chess
from sqlalchemy import ColumnElement, and_, case, func, select
from sqlalchemy.orm import Session

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.tables import (
    EvaluationRow,
    ExperimentRow,
    GameRow,
    ModelCallRow,
    MoveEvaluationRow,
    ToolCallRow,
    TurnRow,
)
from kingsturn.application.ports.experiment_results import (
    AgentPlay,
    ExperimentAgent,
    FinishedGame,
    ResultsInputs,
)
from kingsturn.domain.games import GameStatus
from kingsturn.domain.move_quality import MoveClass, MoveQualityTotals
from kingsturn.domain.sides import color_name
from kingsturn.domain.turns import ToolCallValidity, TurnOutcome


class SqlResultsRepository:
    """What an Experiment's results are computed from, read from the database."""

    def __init__(self, database: Database) -> None:
        self._sessions = database.sessions

    def results_inputs(self, experiment_id: UUID) -> ResultsInputs | None:
        with self._sessions() as session:
            experiment = session.get(ExperimentRow, experiment_id)
            if experiment is None:
                return None
            return ResultsInputs(
                agents=tuple(ExperimentAgent(row.id, row.name) for row in experiment.agents),
                games=_finished_games(session, experiment_id),
                play=_play(session, experiment_id),
                move_quality=_move_quality(session, experiment_id),
            )


def _is_finished_game_of(experiment_id: UUID) -> ColumnElement[bool]:
    return and_(GameRow.experiment_id == experiment_id, GameRow.status == GameStatus.FINISHED)


def _finished_games(session: Session, experiment_id: UUID) -> tuple[FinishedGame, ...]:
    rows = session.execute(
        select(
            GameRow.white_agent_id,
            GameRow.black_agent_id,
            GameRow.start_fen,
            GameRow.result,
            GameRow.forfeit_reason,
        )
        .where(_is_finished_game_of(experiment_id))
        .order_by(GameRow.queue_number)
    )
    return tuple(
        FinishedGame(white, black, start_fen, result, forfeit_reason)
        for white, black, start_fen, result, forfeit_reason in rows
        if result is not None  # a finished Game always has one
    )


def _play(session: Session, experiment_id: UUID) -> dict[UUID, AgentPlay]:
    turn_sums = session.execute(
        select(
            TurnRow.agent_id,
            func.count(),
            func.count().filter(TurnRow.outcome == TurnOutcome.MOVE),
            func.sum(TurnRow.illegal_move_attempts),
            func.sum(TurnRow.malformed_tool_calls),
        )
        .join(GameRow, TurnRow.game_id == GameRow.id)
        .where(_is_finished_game_of(experiment_id))
        .group_by(TurnRow.agent_id)
    ).all()
    turns = (
        select(TurnRow.id, TurnRow.agent_id)
        .join(GameRow, TurnRow.game_id == GameRow.id)
        .where(_is_finished_game_of(experiment_id))
        .subquery()
    )
    tool_calls = {  # noqa: C416 - dict(result) would read a Result as a mapping
        agent_id: count
        for agent_id, count in session.execute(
            select(turns.c.agent_id, func.count())
            .join(ToolCallRow, ToolCallRow.turn_id == turns.c.id)
            .where(ToolCallRow.validity != ToolCallValidity.SKIPPED)
            .group_by(turns.c.agent_id)
        )
    }
    model_calls = {
        agent_id: (latency, cost if priced == calls else None)
        for agent_id, latency, cost, priced, calls in session.execute(
            select(
                turns.c.agent_id,
                func.sum(ModelCallRow.latency_ms),
                func.sum(ModelCallRow.cost_usd),
                func.count(ModelCallRow.cost_usd),
                func.count(),
            )
            .join(ModelCallRow, ModelCallRow.turn_id == turns.c.id)
            .group_by(turns.c.agent_id)
        )
    }
    play: dict[UUID, AgentPlay] = {}
    for agent_id, turn_count, moves, illegal, malformed in turn_sums:
        latency, cost = model_calls.get(agent_id, (0, Decimal(0)))
        play[agent_id] = AgentPlay(
            turns=turn_count,
            moves=moves,
            illegal_move_attempts=illegal or 0,
            malformed_tool_calls=malformed or 0,
            tool_calls=tool_calls.get(agent_id, 0),
            latency_ms=latency or 0,
            cost_usd=None if cost is None else Decimal(cost),
        )
    return play


def _move_quality(session: Session, experiment_id: UUID) -> dict[UUID, MoveQualityTotals]:
    """Each Agent's judged Moves in the oldest Evaluation set of every finished Game."""
    oldest = (
        select(
            EvaluationRow.id,
            EvaluationRow.game_id,
            func.row_number()
            .over(
                partition_by=EvaluationRow.game_id,
                order_by=(EvaluationRow.evaluated_at, EvaluationRow.id),
            )
            .label("rank"),
        )
        .join(GameRow, EvaluationRow.game_id == GameRow.id)
        .where(_is_finished_game_of(experiment_id))
        .subquery()
    )
    mover = case(
        (MoveEvaluationRow.color == color_name(chess.WHITE), GameRow.white_agent_id),
        else_=GameRow.black_agent_id,
    )
    rows = session.execute(
        select(
            mover,
            MoveEvaluationRow.move_class,
            func.count(),
            func.sum(MoveEvaluationRow.accuracy),
            func.sum(MoveEvaluationRow.centipawn_loss),
        )
        .select_from(MoveEvaluationRow)
        .join(oldest, (oldest.c.id == MoveEvaluationRow.evaluation_id) & (oldest.c.rank == 1))
        .join(GameRow, GameRow.id == oldest.c.game_id)
        .group_by(mover, MoveEvaluationRow.move_class)
    )
    sums: dict[UUID, tuple[dict[MoveClass, int], float, float]] = {}
    for agent_id, move_class, count, accuracy, centipawn_loss in rows:
        counts, accuracy_sum, loss_sum = sums.get(agent_id, (dict.fromkeys(MoveClass, 0), 0, 0))
        counts[MoveClass(move_class)] += count
        sums[agent_id] = (counts, accuracy_sum + accuracy, loss_sum + centipawn_loss)
    return {
        agent_id: MoveQualityTotals(
            moves=sum(counts.values()),
            accuracy=accuracy_sum / sum(counts.values()),
            average_centipawn_loss=loss_sum / sum(counts.values()),
            class_counts=counts,
        )
        for agent_id, (counts, accuracy_sum, loss_sum) in sums.items()
    }
