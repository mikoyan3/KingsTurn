"""The results port's SQL adapter (#31): an Experiment's finished Games and per-Agent sums.

Each sum is one grouped query over the Experiment's finished Games, so the number of queries does
not grow with the number of Games (API-4).
"""

from decimal import Decimal
from uuid import UUID

import chess
from sqlalchemy import ColumnElement, Integer, Subquery, and_, case, func, select
from sqlalchemy.dialects.postgresql import aggregate_order_by
from sqlalchemy.orm import Session

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.tables import (
    AgentRow,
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
    JudgedMove,
    MoveNumberPlay,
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
            games = _finished_games(session, experiment_id)
            return ResultsInputs(
                agents=_agents(session, experiment, games),
                games=games,
                play=_play(session, experiment_id),
                move_quality=_move_quality(session, experiment_id),
                games_awaiting_evaluation=_games_awaiting_evaluation(session, experiment_id),
                judged_moves=_judged_moves(session, experiment_id),
            )


def _agents(
    session: Session, experiment: ExperimentRow, games: tuple[FinishedGame, ...]
) -> tuple[ExperimentAgent, ...]:
    """The Experiment's Agents, plus any Agent that played one of its finished Games unlisted.

    The API only queues Games between an Experiment's Agents, but nothing in the schema ties the
    two, and the fit must rate every player of every Game it is given.
    """
    agents = [ExperimentAgent(row.id, row.name, row.model) for row in experiment.agents]
    listed = {agent.id for agent in agents}
    unlisted = {
        agent_id
        for game in games
        for agent_id in (game.white_agent_id, game.black_agent_id)
        if agent_id not in listed
    }
    if unlisted:
        rows = session.execute(
            select(AgentRow.id, AgentRow.name, AgentRow.model).where(AgentRow.id.in_(unlisted))
        )
        agents.extend(ExperimentAgent(*row) for row in rows.tuples())
    return tuple(agents)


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
    tool_calls = _tool_calls(session, turns)
    tool_sequences = _tool_sequences(session, turns)
    by_move_number = _by_move_number(session, experiment_id)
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
            tool_calls_by_tool=tool_calls.get(agent_id, {}),
            tool_sequences=tool_sequences.get(agent_id, {}),
            latency_ms=latency or 0,
            cost_usd=None if cost is None else Decimal(cost),
            by_move_number=by_move_number.get(agent_id, ()),
        )
    return play


def _tool_calls(session: Session, turns: Subquery) -> dict[UUID, dict[str, int]]:
    """Each Agent's tool calls in ``turns`` by Tool name, skipped calls left out."""
    tool_calls: dict[UUID, dict[str, int]] = {}
    for agent_id, name, count in session.execute(
        select(turns.c.agent_id, ToolCallRow.name, func.count())
        .join(ToolCallRow, ToolCallRow.turn_id == turns.c.id)
        .where(ToolCallRow.validity != ToolCallValidity.SKIPPED)
        .group_by(turns.c.agent_id, ToolCallRow.name)
    ):
        tool_calls.setdefault(agent_id, {})[name] = count
    return tool_calls


def _by_move_number(
    session: Session, experiment_id: UUID
) -> dict[UUID, tuple[MoveNumberPlay, ...]]:
    """Each Agent's Turns and Illegal move attempts by move number, lowest first.

    The move number is the FEN's sixth field, of the position before the Turn.
    """
    move_number = func.split_part(TurnRow.fen_before, " ", 6).cast(Integer)
    rows = session.execute(
        select(
            TurnRow.agent_id,
            move_number,
            func.count(),
            func.sum(TurnRow.illegal_move_attempts),
        )
        .join(GameRow, TurnRow.game_id == GameRow.id)
        .where(_is_finished_game_of(experiment_id))
        .group_by(TurnRow.agent_id, move_number)
        .order_by(move_number)
    )
    by_agent: dict[UUID, list[MoveNumberPlay]] = {}
    for agent_id, number, turns, illegal in rows:
        by_agent.setdefault(agent_id, []).append(MoveNumberPlay(number, turns, illegal or 0))
    return {agent_id: tuple(plays) for agent_id, plays in by_agent.items()}


def _tool_sequences(session: Session, turns: Subquery) -> dict[UUID, dict[tuple[str, ...], int]]:
    """How many of each Agent's ``turns`` made each sequence of tool calls, skipped calls left out.

    Turns without a tool call are not counted here.
    """
    per_turn = (
        select(
            turns.c.agent_id,
            func.array_agg(aggregate_order_by(ToolCallRow.name, ToolCallRow.sequence)).label(
                "tools"
            ),
        )
        .join(ToolCallRow, ToolCallRow.turn_id == turns.c.id)
        .where(ToolCallRow.validity != ToolCallValidity.SKIPPED)
        .group_by(turns.c.id, turns.c.agent_id)
        .subquery()
    )
    sequences: dict[UUID, dict[tuple[str, ...], int]] = {}
    for agent_id, tools, count in session.execute(
        select(per_turn.c.agent_id, per_turn.c.tools, func.count()).group_by(
            per_turn.c.agent_id, per_turn.c.tools
        )
    ):
        sequences.setdefault(agent_id, {})[tuple(tools)] = count
    return sequences


def _games_awaiting_evaluation(session: Session, experiment_id: UUID) -> int:
    """The finished Games with no Evaluation set yet."""
    evaluated = select(EvaluationRow.id).where(EvaluationRow.game_id == GameRow.id).exists()
    count = session.scalar(
        select(func.count()).where(_is_finished_game_of(experiment_id), ~evaluated)
    )
    return count or 0


def _oldest_evaluations(experiment_id: UUID) -> Subquery:
    """The Evaluation sets of the Experiment's finished Games, ``rank`` 1 for each Game's oldest."""
    return (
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


def _mover() -> ColumnElement[UUID]:
    """The Agent who played the judged Move."""
    return case(
        (MoveEvaluationRow.color == color_name(chess.WHITE), GameRow.white_agent_id),
        else_=GameRow.black_agent_id,
    )


def _judged_moves(session: Session, experiment_id: UUID) -> tuple[JudgedMove, ...]:
    """Each judged Move of the oldest Evaluation sets, with the position before it."""
    oldest = _oldest_evaluations(experiment_id)
    rows = session.execute(
        select(_mover(), TurnRow.fen_before, MoveEvaluationRow.accuracy)
        .select_from(MoveEvaluationRow)
        .join(oldest, (oldest.c.id == MoveEvaluationRow.evaluation_id) & (oldest.c.rank == 1))
        .join(GameRow, GameRow.id == oldest.c.game_id)
        .join(TurnRow, (TurnRow.game_id == GameRow.id) & (TurnRow.ply == MoveEvaluationRow.ply))
    )
    return tuple(JudgedMove(agent_id, fen, accuracy) for agent_id, fen, accuracy in rows)


def _move_quality(session: Session, experiment_id: UUID) -> dict[UUID, MoveQualityTotals]:
    """Each Agent's judged Moves in the oldest Evaluation set of every finished Game."""
    oldest = _oldest_evaluations(experiment_id)
    mover = _mover()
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
