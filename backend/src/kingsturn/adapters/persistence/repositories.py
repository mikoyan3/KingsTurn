"""SQLAlchemy implementations of the configuration and Game repositories, plus read queries."""

import dataclasses
import json
import logging
from collections.abc import Collection, Sequence
from datetime import datetime
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.tables import (
    AgentRow,
    EvaluationRow,
    ExperimentRow,
    GameRow,
    HarnessVersionRow,
    InfrastructureEventRow,
    ModelCallRow,
    MoveEvaluationRow,
    QueueControlRow,
    ToolCallRow,
    TurnInProgressRow,
    TurnRow,
)
from kingsturn.application.game_read_model import (
    GameReadModel,
    InfrastructureEventReadModel,
    ModelCallReadModel,
    ToolCallReadModel,
    TurnInProgressReadModel,
    TurnReadModel,
)
from kingsturn.application.ports.games import (
    ClaimedGame,
    ExperimentReadModel,
    GameNoLongerRunning,
    QueueStatus,
    RunningGame,
    RunningGameSummary,
)
from kingsturn.application.ports.harness_versions import (
    HarnessVersionEntry,
    HarnessVersionNameTaken,
)
from kingsturn.domain.chess_rules import IllegalMoveKind, Termination
from kingsturn.domain.evaluations import EvaluatedMove, GameEvaluation
from kingsturn.domain.games import DecidedEnding, GameEnding, GameSeats, GameStatus
from kingsturn.domain.harness import (
    Agent,
    HarnessVersion,
    ReasoningEffort,
    ToolCallProtocol,
    TurnBudget,
)
from kingsturn.domain.move_quality import MoveClass, MoveJudgement, Score
from kingsturn.domain.referee import RefereeSettings
from kingsturn.domain.turns import (
    ForfeitReason,
    InfrastructureEvent,
    InfrastructureEventKind,
    ModelCallRecord,
    ToolCallRecord,
    ToolCallValidity,
    TurnOutcome,
    TurnRecord,
)

logger = logging.getLogger(__name__)

NUL = "\x00"
# SYMBOL FOR NULL: what a NUL character is stored as, since Postgres text rejects NUL (ADR-0017).
NUL_SYMBOL = "\u2400"


class _NulSafe:
    """Makes text storable in Postgres, remembering whether any NUL had to be replaced."""

    def __init__(self) -> None:
        self.replaced = False

    def __call__(self, text: str) -> str:
        if NUL not in text:
            return text
        self.replaced = True
        return text.replace(NUL, NUL_SYMBOL)

    def optional(self, text: str | None) -> str | None:
        return None if text is None else self(text)


def harness_from_row(row: HarnessVersionRow) -> HarnessVersion:
    effort: ReasoningEffort | None = row.reasoning_effort  # type: ignore[assignment]
    return HarnessVersion(
        id=row.id,
        name=row.name,
        system_prompt=row.system_prompt,
        turn_message_template=row.turn_message_template,
        no_tool_call_reminder=row.no_tool_call_reminder,
        tool_set=row.tool_set,
        tool_call_protocol=ToolCallProtocol(row.tool_call_protocol),
        temperature=row.temperature,
        reasoning_effort=effort,
        turn_budget=TurnBudget(
            max_model_calls=row.max_model_calls,
            max_output_tokens=row.max_output_tokens,
            max_illegal_move_attempts=row.max_illegal_move_attempts,
            max_malformed_tool_calls=row.max_malformed_tool_calls,
            max_note_chars=row.max_note_chars,
        ),
    )


def harness_entry_from_row(row: HarnessVersionRow) -> HarnessVersionEntry:
    return HarnessVersionEntry(
        version=harness_from_row(row),
        based_on_id=row.based_on_id,
        change_note=row.change_note,
        created_at=row.created_at,
    )


def agent_from_row(row: AgentRow) -> Agent:
    return Agent(
        id=row.id, name=row.name, model=row.model, harness=harness_from_row(row.harness_version)
    )


class SqlConfigurationRepository:
    """Experiments, Agents and Harness versions from the database."""

    def __init__(self, database: Database) -> None:
        self._database = database

    def list_harness_versions(self) -> list[HarnessVersionEntry]:
        with Session(self._database.engine) as session:
            statement = select(HarnessVersionRow).order_by(
                HarnessVersionRow.created_at, HarnessVersionRow.name
            )
            return [harness_entry_from_row(row) for row in session.scalars(statement)]

    def get_harness_version(self, version_id: UUID) -> HarnessVersionEntry | None:
        with Session(self._database.engine) as session:
            row = session.get(HarnessVersionRow, version_id)
            return None if row is None else harness_entry_from_row(row)

    def add_harness_version(self, entry: HarnessVersionEntry) -> None:
        version = entry.version
        budget = version.turn_budget
        values = {
            "id": version.id,
            "name": version.name,
            "system_prompt": version.system_prompt,
            "turn_message_template": version.turn_message_template,
            "no_tool_call_reminder": version.no_tool_call_reminder,
            "tool_set": version.tool_set,
            "tool_call_protocol": str(version.tool_call_protocol),
            "temperature": version.temperature,
            "reasoning_effort": version.reasoning_effort,
            "max_model_calls": budget.max_model_calls,
            "max_output_tokens": budget.max_output_tokens,
            "max_illegal_move_attempts": budget.max_illegal_move_attempts,
            "max_malformed_tool_calls": budget.max_malformed_tool_calls,
            "max_note_chars": budget.max_note_chars,
            "created_at": entry.created_at,
            "based_on_id": entry.based_on_id,
            "change_note": entry.change_note,
        }
        with Session(self._database.engine) as session, session.begin():
            inserted = session.execute(
                insert(HarnessVersionRow)
                .values(**values)
                .on_conflict_do_nothing(index_elements=[HarnessVersionRow.name])
                .returning(HarnessVersionRow.id)
            ).first()
        if inserted is None:
            raise HarnessVersionNameTaken(version.name)

    def get_agent(self, agent_id: UUID) -> Agent | None:
        with Session(self._database.engine) as session:
            row = session.get(AgentRow, agent_id)
            if row is None:
                return None
            return agent_from_row(row)

    def experiment_agent_ids(self, experiment_id: UUID) -> frozenset[UUID] | None:
        with Session(self._database.engine) as session:
            row = session.get(ExperimentRow, experiment_id)
            return None if row is None else frozenset(agent.id for agent in row.agents)

    def get_experiment(self, experiment_id: UUID) -> ExperimentReadModel | None:
        with Session(self._database.engine) as session:
            row = session.get(ExperimentRow, experiment_id)
            return None if row is None else _experiment_read_model(row)

    def list_experiments(self) -> list[ExperimentReadModel]:
        """Every Experiment with its Agents and their Harness versions, oldest first."""
        with Session(self._database.engine) as session:
            statement = (
                select(ExperimentRow)
                .options(selectinload(ExperimentRow.agents))
                .order_by(ExperimentRow.created_at)
            )
            return [_experiment_read_model(row) for row in session.scalars(statement)]


def _experiment_read_model(row: ExperimentRow) -> ExperimentReadModel:
    return ExperimentReadModel(
        id=row.id,
        name=row.name,
        agents=tuple(agent_from_row(agent) for agent in row.agents),
        opening_suite=row.opening_suite,
        spending_cap_usd=row.spending_cap_usd,
    )


class SqlGameRepository:
    """Games and their Turn traces in the database. Each method is one transaction."""

    def __init__(self, database: Database) -> None:
        self._database = database

    def _insert(
        self,
        experiment_id: UUID,
        white: Agent,
        black: Agent,
        start_fen: str,
        status: GameStatus,
        started_at: datetime,
    ) -> UUID:
        game_id = uuid4()
        with Session(self._database.engine) as session, session.begin():
            session.add(
                GameRow(
                    id=game_id,
                    experiment_id=experiment_id,
                    white_agent_id=white.id,
                    black_agent_id=black.id,
                    start_fen=start_fen,
                    status=str(status),
                    started_at=started_at,
                )
            )
        return game_id

    def queue_game(
        self,
        *,
        experiment_id: UUID,
        white: Agent,
        black: Agent,
        start_fen: str,
        queued_at: datetime,
    ) -> UUID:
        return self._insert(experiment_id, white, black, start_fen, GameStatus.QUEUED, queued_at)

    def queue_games(self, games: Sequence[GameSeats], *, queued_at: datetime) -> list[UUID]:
        rows = [
            GameRow(
                id=uuid4(),
                experiment_id=seats.experiment_id,
                white_agent_id=seats.white.id,
                black_agent_id=seats.black.id,
                start_fen=seats.start_fen,
                status=str(GameStatus.QUEUED),
                started_at=queued_at,
                seed=seats.seed,
            )
            for seats in games
        ]
        ids = [row.id for row in rows]
        with Session(self._database.engine) as session, session.begin():
            # One flush per row: the database numbers ``queue_number`` in insertion order, which
            # a batched insert does not promise.
            for row in rows:
                session.add(row)
                session.flush()
        return ids

    def claim_next_queued(self, *, claimed_at: datetime) -> ClaimedGame | None:
        # FOR UPDATE SKIP LOCKED: a concurrent claimer skips the row this transaction has locked
        # and takes the next one, so no Game is claimed twice and no claimer waits for another.
        # ``of=GameRow`` because the Agents are joined in and only the Game row is to be locked.
        statement = (
            select(GameRow)
            .where(GameRow.status == str(GameStatus.QUEUED))
            .order_by(GameRow.started_at, GameRow.queue_number)
            .limit(1)
            .with_for_update(skip_locked=True, of=GameRow)
        )
        with Session(self._database.engine) as session, session.begin():
            game = session.scalars(statement).one_or_none()
            if game is None:
                return None
            game.status = str(GameStatus.RUNNING)
            game.started_at = claimed_at
            return ClaimedGame(
                game_id=game.id,
                experiment_id=game.experiment_id,
                white=agent_from_row(game.white_agent),
                black=agent_from_row(game.black_agent),
                start_fen=game.start_fen,
                seed=game.seed,
            )

    def add_turn(self, game_id: UUID, turn: TurnRecord) -> None:
        with Session(self._database.engine) as session, session.begin():
            _lock_running_game(session, game_id)
            _add_turn_rows(session, game_id, turn)
            _delete_turn_in_progress(session, game_id)

    def save_turn_in_progress(self, game_id: UUID, turn: TurnRecord) -> None:
        with Session(self._database.engine) as session, session.begin():
            try:
                _lock_running_game(session, game_id)
            except GameNoLongerRunning:
                return  # closed meanwhile (by the sweep): a closed Game has no Turn in progress
            session.merge(
                TurnInProgressRow(
                    game_id=game_id,
                    ply=turn.ply,
                    color=turn.color,
                    agent_id=turn.agent_id,
                    model_call_count=len(turn.model_calls),
                    tool_calls=[_tool_call_json(call) for call in turn.tool_calls],
                    turn_record=_turn_record_json(turn),
                )
            )

    def close_game(
        self,
        game_id: UUID,
        ending: GameEnding,
        *,
        pgn: str,
        finished_at: datetime,
    ) -> None:
        with Session(self._database.engine) as session, session.begin():
            game = _lock_running_game(session, game_id)
            if isinstance(ending, DecidedEnding):
                game.status = str(GameStatus.FINISHED)
                game.result = ending.outcome.result
                game.termination = str(ending.outcome.termination)
                game.forfeit_reason = (
                    None if ending.forfeit_reason is None else str(ending.forfeit_reason)
                )
            else:
                if ending.turn is not None:
                    _add_turn_rows(session, game_id, ending.turn)
                elif ending.event is not None:
                    _add_event_to_last_turn(session, game, ending.event)
                game.status = str(GameStatus.ABORTED)
            game.pgn = pgn
            game.finished_at = finished_at
            _delete_turn_in_progress(session, game_id)

    def running_games(self) -> list[RunningGame]:
        with Session(self._database.engine) as session:
            statement = (
                select(GameRow)
                .where(GameRow.status == str(GameStatus.RUNNING))
                .order_by(GameRow.started_at, GameRow.id)
                .options(selectinload(GameRow.turns), selectinload(GameRow.turn_in_progress))
            )
            return [_running_game(game) for game in session.scalars(statement)]

    def read_game(self, game_id: UUID) -> GameReadModel | None:
        """A Game with every Turn and its full trace, read as the Game read model (#105)."""
        with Session(self._database.engine) as session:
            statement = (
                select(GameRow)
                .where(GameRow.id == game_id)
                .options(
                    selectinload(GameRow.turns).selectinload(TurnRow.model_calls),
                    selectinload(GameRow.turns).selectinload(TurnRow.tool_calls),
                    selectinload(GameRow.turns).selectinload(TurnRow.infrastructure_events),
                    selectinload(GameRow.turn_in_progress),
                )
            )
            game = session.scalars(statement).one_or_none()
            return None if game is None else _game_read_model(game)

    # --- the Game queue port (#26) -------------------------------------------------------------

    def queue_status(self) -> QueueStatus:
        with Session(self._database.engine) as session:
            running = session.scalars(
                select(GameRow)
                .where(GameRow.status == str(GameStatus.RUNNING))
                .order_by(GameRow.started_at, GameRow.queue_number)
                .limit(1)
            ).one_or_none()
            queued = session.scalar(
                select(func.count()).where(GameRow.status == str(GameStatus.QUEUED))
            )
            spend = session.scalar(select(func.coalesce(func.sum(ModelCallRow.cost_usd), 0)))
            control = session.get(QueueControlRow, _QUEUE_CONTROL_ID)
            return QueueStatus(
                running=None
                if running is None
                else RunningGameSummary(
                    running.id, running.white_agent.name, running.black_agent.name
                ),
                queued=queued or 0,
                # The column's scale: a plain decimal, never "1E+1".
                spend_usd=Decimal(spend or 0),
                stop_requested=control is not None and control.stop_requested,
            )

    def spend_usd(self, experiment_id: UUID | None = None) -> Decimal:
        statement = select(func.coalesce(func.sum(ModelCallRow.cost_usd), 0))
        if experiment_id is not None:
            statement = (
                statement.join(TurnRow, ModelCallRow.turn_id == TurnRow.id)
                .join(GameRow, TurnRow.game_id == GameRow.id)
                .where(GameRow.experiment_id == experiment_id)
            )
        with Session(self._database.engine) as session:
            # The column's scale: a plain decimal, never "1E+1".
            return Decimal(session.scalar(statement) or 0)

    def measured_cost_per_turn(self, agent_ids: Collection[UUID]) -> dict[UUID, Decimal]:
        # One row per Turn whose model calls are all priced (COUNT(cost) skips NULLs).
        priced_turns = (
            select(
                ModelCallRow.turn_id,
                func.sum(ModelCallRow.cost_usd).label("cost"),
            )
            .group_by(ModelCallRow.turn_id)
            .having(func.count() == func.count(ModelCallRow.cost_usd))
            .subquery()
        )
        statement = (
            select(TurnRow.agent_id, func.avg(priced_turns.c.cost))
            .join(priced_turns, priced_turns.c.turn_id == TurnRow.id)
            .where(TurnRow.agent_id.in_(list(agent_ids)))
            .group_by(TurnRow.agent_id)
        )
        with Session(self._database.engine) as session:
            return {agent_id: Decimal(cost) for agent_id, cost in session.execute(statement)}

    def next_queued(self) -> GameSeats | None:
        with Session(self._database.engine) as session:
            game = session.scalars(
                select(GameRow)
                .where(GameRow.status == str(GameStatus.QUEUED))
                .order_by(GameRow.started_at, GameRow.queue_number)
                .limit(1)
            ).one_or_none()
            if game is None:
                return None
            return GameSeats(
                experiment_id=game.experiment_id,
                white=agent_from_row(game.white_agent),
                black=agent_from_row(game.black_agent),
                start_fen=game.start_fen,
                seed=game.seed,
            )

    def stop_requested(self) -> bool:
        with Session(self._database.engine) as session:
            control = session.get(QueueControlRow, _QUEUE_CONTROL_ID)
            return control is not None and control.stop_requested

    def stop_after_current(self) -> None:
        self._set_stop_requested(True)

    def resume(self) -> None:
        self._set_stop_requested(False)

    def _set_stop_requested(self, value: bool) -> None:
        statement = (
            insert(QueueControlRow)
            .values(id=_QUEUE_CONTROL_ID, stop_requested=value)
            .on_conflict_do_update(index_elements=["id"], set_={"stop_requested": value})
        )
        with Session(self._database.engine) as session, session.begin():
            session.execute(statement)

    # --- the Evaluation repository port (#125) --------------------------------------------------

    def add_evaluation(self, game_id: UUID, evaluation: GameEvaluation) -> None:
        """Insert a new Evaluation set of the Game with its judged Moves, in one transaction."""
        settings = evaluation.settings
        with Session(self._database.engine) as session, session.begin():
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

    def evaluations(self, game_id: UUID) -> list[GameEvaluation]:
        """Every Evaluation set of the Game, oldest first."""
        with Session(self._database.engine) as session:
            statement = (
                select(EvaluationRow)
                .where(EvaluationRow.game_id == game_id)
                .order_by(EvaluationRow.evaluated_at, EvaluationRow.id)
                .options(selectinload(EvaluationRow.moves))
            )
            return [_game_evaluation(row) for row in session.scalars(statement)]


_QUEUE_CONTROL_ID = 1
"""The one row of ``queue_control``."""


def _game_read_model(game: GameRow) -> GameReadModel:
    """The read model of a Game row with its Turns loaded. The only place rows become reads."""
    return GameReadModel(
        id=game.id,
        experiment_id=game.experiment_id,
        white=agent_from_row(game.white_agent),
        black=agent_from_row(game.black_agent),
        start_fen=game.start_fen,
        status=GameStatus(game.status),
        result=game.result,
        termination=None if game.termination is None else Termination(game.termination),
        forfeit_reason=None if game.forfeit_reason is None else ForfeitReason(game.forfeit_reason),
        pgn=game.pgn,
        started_at=game.started_at,
        finished_at=game.finished_at,
        turns=tuple(_turn_read_model(turn) for turn in game.turns),
        turn_in_progress=None
        if game.turn_in_progress is None
        else _turn_in_progress_read_model(game.turn_in_progress),
        seed=game.seed,
    )


def _turn_in_progress_read_model(row: TurnInProgressRow) -> TurnInProgressReadModel:
    return TurnInProgressReadModel(
        ply=row.ply,
        color=row.color,
        agent_id=row.agent_id,
        model_call_count=row.model_call_count,
        tool_calls=tuple(
            ToolCallReadModel(
                sequence=call["sequence"],
                model_call_sequence=call["model_call_sequence"],
                call_id=call["call_id"],
                name=call["name"],
                arguments=call["arguments"],
                result=call["result"],
                validity=ToolCallValidity(call["validity"]),
                nul_replaced=call["nul_replaced"],
                illegal_move_kind=(
                    None
                    if call["illegal_move_kind"] is None
                    else IllegalMoveKind(call["illegal_move_kind"])
                ),
                notation_mismatch=call["notation_mismatch"],
            )
            for call in row.tool_calls
        ),
    )


def _turn_read_model(turn: TurnRow) -> TurnReadModel:
    """A Turn row as read: its stored totals, and its calls and events in their recorded order."""
    return TurnReadModel(
        ply=turn.ply,
        color=turn.color,
        agent_id=turn.agent_id,
        fen_before=turn.fen_before,
        turn_message=turn.turn_message,
        note_received=turn.note_received,
        note_written=turn.note_written,
        note_truncated=turn.note_truncated,
        outcome=TurnOutcome(turn.outcome),
        move_uci=turn.move_uci,
        move_san=turn.move_san,
        forfeit_reason=None if turn.forfeit_reason is None else ForfeitReason(turn.forfeit_reason),
        model_call_count=turn.model_call_count,
        illegal_move_attempts=turn.illegal_move_attempts,
        malformed_tool_calls=turn.malformed_tool_calls,
        input_tokens=turn.input_tokens,
        output_tokens=turn.output_tokens,
        reasoning_tokens=turn.reasoning_tokens,
        model_calls=tuple(
            ModelCallReadModel(
                sequence=call.sequence,
                raw_request=call.raw_request,
                raw_response=call.raw_response,
                input_tokens=call.input_tokens,
                output_tokens=call.output_tokens,
                reasoning_tokens=call.reasoning_tokens,
                latency_ms=call.latency_ms,
                retries=call.retries,
                finish_reason=call.finish_reason,
                nul_replaced=call.nul_replaced,
                cost_usd=call.cost_usd,
                price_table_version=call.price_table_version,
            )
            for call in turn.model_calls
        ),
        tool_calls=tuple(
            ToolCallReadModel(
                sequence=call.sequence,
                model_call_sequence=call.model_call_sequence,
                call_id=call.call_id,
                name=call.name,
                arguments=call.arguments,
                result=call.result,
                validity=ToolCallValidity(call.validity),
                nul_replaced=call.nul_replaced,
                illegal_move_kind=(
                    None
                    if call.illegal_move_kind is None
                    else IllegalMoveKind(call.illegal_move_kind)
                ),
                notation_mismatch=call.notation_mismatch,
            )
            for call in turn.tool_calls
        ),
        infrastructure_events=tuple(
            InfrastructureEventReadModel(
                sequence=event.sequence,
                model_call_sequence=event.model_call_sequence,
                kind=InfrastructureEventKind(event.kind),
                message=event.message,
                status_code=event.status_code,
                retry_after_seconds=event.retry_after_seconds,
                latency_ms=event.latency_ms,
                possibly_billed=event.possibly_billed,
                raw_request=event.raw_request,
                raw_response=event.raw_response,
                nul_replaced=event.nul_replaced,
            )
            for event in turn.infrastructure_events
        ),
    )


def _running_game(game: GameRow) -> RunningGame:
    """What the stale-Game sweep needs of a running Game, from its stored Turns (#68, #100)."""
    last = game.turns[-1] if game.turns else None
    return RunningGame(
        game_id=game.id,
        experiment_id=game.experiment_id,
        white=agent_from_row(game.white_agent),
        black=agent_from_row(game.black_agent),
        start_fen=game.start_fen,
        moves_uci=tuple(t.move_uci for t in game.turns if t.move_uci is not None),
        last_outcome=None if last is None else TurnOutcome(last.outcome),
        last_forfeit_reason=(
            None
            if last is None or last.forfeit_reason is None
            else ForfeitReason(last.forfeit_reason)
        ),
        turn_in_progress=_saved_turn_record(game),
    )


def _saved_turn_record(game: GameRow) -> TurnRecord | None:
    """The full record of the Game's Turn in progress, or ``None`` without a readable one (#131).

    A record that cannot be read (corrupt, or written before a record field was renamed) is logged
    and treated as missing, so the sweep still closes the Game with an empty interrupted Turn.
    """
    saved = game.turn_in_progress
    if saved is None or saved.turn_record is None:
        return None
    try:
        return _turn_record_from_json(saved.turn_record)
    except (ValueError, TypeError, KeyError):
        logger.warning("Unreadable Turn in progress of Game %s; ignored", game.id, exc_info=True)
        return None


def _lock_running_game(session: Session, game_id: UUID) -> GameRow:
    """The Game row, locked until the transaction ends, if the Game is still ``running``.

    A write to a Game closed meanwhile by the stale-Game sweep (#68) must not happen, or an aborted
    Game could gain Turns or a result. The lock also makes the check and the write one step.
    """
    game = session.scalars(
        select(GameRow).where(GameRow.id == game_id).with_for_update(of=GameRow)
    ).one()
    if game.status != str(GameStatus.RUNNING):
        raise GameNoLongerRunning(game_id)
    return game


def _add_event_to_last_turn(session: Session, game: GameRow, event: InfrastructureEvent) -> None:
    """Append ``event`` to the Game's last stored Turn, after the events it already has."""
    last_turn = game.turns[-1]
    next_sequence = (
        session.scalar(
            select(func.max(InfrastructureEventRow.sequence)).where(
                InfrastructureEventRow.turn_id == last_turn.id
            )
        )
        or 0
    ) + 1
    session.add(_event_row(last_turn.id, next_sequence, event))


def _add_turn_rows(session: Session, game_id: UUID, turn: TurnRecord) -> None:
    """Add a Turn and its model calls, tool calls and infrastructure events to ``session``."""
    turn_id = uuid4()
    # A Note is the Model's own text, so it and the Turn message showing it may hold a NUL
    # (ADR-0017); the tool call that wrote the Note carries the NUL-replaced flag.
    safe = _NulSafe()
    session.add(
        TurnRow(
            id=turn_id,
            game_id=game_id,
            ply=turn.ply,
            color=turn.color,
            agent_id=turn.agent_id,
            fen_before=turn.fen_before,
            turn_message=safe(turn.turn_message),
            note_received=safe.optional(turn.note_received),
            note_written=safe.optional(turn.note_written),
            note_truncated=turn.note_truncated,
            outcome=str(turn.outcome),
            move_uci=turn.move_uci,
            move_san=turn.move_san,
            forfeit_reason=turn.forfeit_reason,
            model_call_count=len(turn.model_calls),
            illegal_move_attempts=turn.illegal_move_attempts,
            malformed_tool_calls=turn.malformed_tool_calls,
            input_tokens=turn.input_tokens,
            output_tokens=turn.output_tokens,
            reasoning_tokens=turn.reasoning_tokens,
        )
    )
    session.flush()
    session.add_all(_model_call_row(turn_id, call) for call in turn.model_calls)
    session.add_all(_tool_call_row(turn_id, call) for call in turn.tool_calls)
    session.add_all(
        _event_row(turn_id, sequence, event)
        for sequence, event in enumerate(turn.infrastructure_events, start=1)
    )


# Model and Provider text can contain NUL; every such field goes through ``_NulSafe`` (ADR-0017).


def _model_call_row(turn_id: UUID, call: ModelCallRecord) -> ModelCallRow:
    safe = _NulSafe()
    return ModelCallRow(
        id=uuid4(),
        turn_id=turn_id,
        sequence=call.sequence,
        raw_request=safe(call.raw_request),
        raw_response=safe(call.raw_response),
        input_tokens=call.input_tokens,
        output_tokens=call.output_tokens,
        reasoning_tokens=call.reasoning_tokens,
        latency_ms=call.latency_ms,
        retries=call.retries,
        finish_reason=safe.optional(call.finish_reason),
        nul_replaced=safe.replaced,
        cost_usd=call.cost_usd,
        price_table_version=call.price_table_version,
    )


def _tool_call_row(turn_id: UUID, call: ToolCallRecord) -> ToolCallRow:
    safe = _NulSafe()
    return ToolCallRow(
        id=uuid4(),
        turn_id=turn_id,
        sequence=call.sequence,
        model_call_sequence=call.model_call_sequence,
        call_id=safe(call.call_id),
        name=safe(call.name),
        arguments=safe(call.arguments),
        result=safe(call.result),
        validity=str(call.validity),
        nul_replaced=safe.replaced,
        illegal_move_kind=None if call.illegal_move_kind is None else str(call.illegal_move_kind),
        notation_mismatch=call.notation_mismatch,
    )


def _tool_call_json(call: ToolCallRecord) -> dict[str, Any]:
    """A tool call of the Turn in progress as one JSON object (the ``ToolCallRow`` fields)."""
    safe = _NulSafe()
    return {
        "sequence": call.sequence,
        "model_call_sequence": call.model_call_sequence,
        "call_id": safe(call.call_id),
        "name": safe(call.name),
        "arguments": safe(call.arguments),
        "result": safe(call.result),
        "validity": str(call.validity),
        "nul_replaced": safe.replaced,
        "illegal_move_kind": None
        if call.illegal_move_kind is None
        else str(call.illegal_move_kind),
        "notation_mismatch": call.notation_mismatch,
    }


def _turn_record_json(turn: TurnRecord) -> str:
    """The whole Turn record as JSON text (#131). JSON writes a NUL as an escape, so it stays."""
    return json.dumps(dataclasses.asdict(turn), default=str)


def _turn_record_from_json(text: str) -> TurnRecord:
    """The Turn record ``_turn_record_json`` wrote, with its enums, UUID and Decimals restored."""
    data = json.loads(text)
    return TurnRecord(
        ply=data["ply"],
        color=data["color"],
        agent_id=UUID(data["agent_id"]),
        fen_before=data["fen_before"],
        turn_message=data["turn_message"],
        note_received=data.get("note_received"),
        note_written=data.get("note_written"),
        note_truncated=data.get("note_truncated"),
        outcome=None if data["outcome"] is None else TurnOutcome(data["outcome"]),
        move_uci=data["move_uci"],
        move_san=data["move_san"],
        forfeit_reason=None
        if data["forfeit_reason"] is None
        else ForfeitReason(data["forfeit_reason"]),
        model_calls=[
            ModelCallRecord(
                **{
                    **call,
                    "cost_usd": None if call["cost_usd"] is None else Decimal(call["cost_usd"]),
                }
            )
            for call in data["model_calls"]
        ],
        tool_calls=[
            ToolCallRecord(
                **{
                    **call,
                    "validity": ToolCallValidity(call["validity"]),
                    "illegal_move_kind": None
                    if call["illegal_move_kind"] is None
                    else IllegalMoveKind(call["illegal_move_kind"]),
                }
            )
            for call in data["tool_calls"]
        ],
        infrastructure_events=[
            InfrastructureEvent(**{**event, "kind": InfrastructureEventKind(event["kind"])})
            for event in data["infrastructure_events"]
        ],
    )


def _delete_turn_in_progress(session: Session, game_id: UUID) -> None:
    session.execute(delete(TurnInProgressRow).where(TurnInProgressRow.game_id == game_id))


def _event_row(turn_id: UUID, sequence: int, event: InfrastructureEvent) -> InfrastructureEventRow:
    safe = _NulSafe()
    return InfrastructureEventRow(
        id=uuid4(),
        turn_id=turn_id,
        sequence=sequence,
        model_call_sequence=event.model_call_sequence,
        kind=str(event.kind),
        message=safe(event.message),
        status_code=event.status_code,
        retry_after_seconds=event.retry_after_seconds,
        latency_ms=event.latency_ms,
        possibly_billed=event.possibly_billed,
        raw_request=safe.optional(event.raw_request),
        raw_response=safe.optional(event.raw_response),
        nul_replaced=safe.replaced,
    )


def _move_evaluation_row(evaluation_id: UUID, move: EvaluatedMove) -> MoveEvaluationRow:
    judgement = move.judgement
    second = move.second_score
    return MoveEvaluationRow(
        evaluation_id=evaluation_id,
        ply=move.ply,
        color=move.color,
        move_uci=move.move_uci,
        best_move_uci=move.best_move_uci,
        best_centipawns=move.best_score.centipawns,
        best_mate=move.best_score.mate,
        second_move_uci=move.second_move_uci,
        second_centipawns=None if second is None else second.centipawns,
        second_mate=None if second is None else second.mate,
        after_centipawns=move.score_after.centipawns,
        after_mate=move.score_after.mate,
        move_class=str(judgement.move_class),
        winning_chances_before=judgement.winning_chances_before,
        winning_chances_after=judgement.winning_chances_after,
        loss=judgement.loss,
        centipawn_loss=judgement.centipawn_loss,
        accuracy=judgement.accuracy,
    )


def _score(centipawns: int | None, mate: int | None) -> Score | None:
    if centipawns is None and mate is None:
        return None
    return Score(centipawns=centipawns, mate=mate)


def _game_evaluation(row: EvaluationRow) -> GameEvaluation:
    return GameEvaluation(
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
    best = _score(row.best_centipawns, row.best_mate)
    after = _score(row.after_centipawns, row.after_mate)
    if best is None or after is None:
        raise ValueError(f"move_evaluations row {row.evaluation_id}/{row.ply} has no Score")
    return EvaluatedMove(
        ply=row.ply,
        color=row.color,
        move_uci=row.move_uci,
        best_move_uci=row.best_move_uci,
        best_score=best,
        second_move_uci=row.second_move_uci,
        second_score=_score(row.second_centipawns, row.second_mate),
        score_after=after,
        judgement=MoveJudgement(
            move_class=MoveClass(row.move_class),
            winning_chances_before=row.winning_chances_before,
            winning_chances_after=row.winning_chances_after,
            loss=row.loss,
            centipawn_loss=row.centipawn_loss,
            accuracy=row.accuracy,
        ),
    )
