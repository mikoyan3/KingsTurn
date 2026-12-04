"""SQLAlchemy implementations of the configuration and Game repositories, plus read queries."""

from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.tables import (
    AgentRow,
    ExperimentRow,
    GameRow,
    HarnessVersionRow,
    InfrastructureEventRow,
    ModelCallRow,
    ToolCallRow,
    TurnRow,
)
from kingsturn.domain.chess_rules import GameOutcome
from kingsturn.domain.harness import (
    Agent,
    HarnessVersion,
    ReasoningEffort,
    ToolCallProtocol,
    TurnBudget,
)
from kingsturn.domain.turns import TurnRecord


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


class SqlConfigurationRepository:
    """Experiments and Agents from the database."""

    def __init__(self, database: Database) -> None:
        self._database = database

    def get_agent(self, agent_id: UUID) -> Agent | None:
        with Session(self._database.engine) as session:
            row = session.get(AgentRow, agent_id)
            if row is None:
                return None
            return Agent(
                id=row.id,
                name=row.name,
                model=row.model,
                harness=harness_from_row(row.harness_version),
            )

    def experiment_agent_ids(self, experiment_id: UUID) -> frozenset[UUID] | None:
        with Session(self._database.engine) as session:
            row = session.get(ExperimentRow, experiment_id)
            return None if row is None else frozenset(agent.id for agent in row.agents)

    def list_experiments(self) -> list[ExperimentRow]:
        """Every Experiment with its Agents and their Harness versions, oldest first."""
        with Session(self._database.engine) as session:
            statement = (
                select(ExperimentRow)
                .options(selectinload(ExperimentRow.agents))
                .order_by(ExperimentRow.created_at)
            )
            return list(session.scalars(statement))


class SqlGameRepository:
    """Games and their Turn traces in the database. Each method is one transaction."""

    def __init__(self, database: Database) -> None:
        self._database = database

    def create_game(
        self,
        *,
        experiment_id: UUID,
        white: Agent,
        black: Agent,
        start_fen: str,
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
                    status="running",
                    started_at=started_at,
                )
            )
        return game_id

    def add_turn(self, game_id: UUID, turn: TurnRecord) -> None:
        turn_id = uuid4()
        with Session(self._database.engine) as session, session.begin():
            session.add(
                TurnRow(
                    id=turn_id,
                    game_id=game_id,
                    ply=turn.ply,
                    color=turn.color,
                    agent_id=turn.agent_id,
                    fen_before=turn.fen_before,
                    turn_message=turn.turn_message,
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
            session.add_all(
                ModelCallRow(
                    id=uuid4(),
                    turn_id=turn_id,
                    sequence=call.sequence,
                    raw_request=call.raw_request,
                    raw_response=call.raw_response,
                    input_tokens=call.input_tokens,
                    output_tokens=call.output_tokens,
                    reasoning_tokens=call.reasoning_tokens,
                    latency_ms=call.latency_ms,
                    retries=call.retries,
                    finish_reason=call.finish_reason,
                )
                for call in turn.model_calls
            )
            session.add_all(
                ToolCallRow(
                    id=uuid4(),
                    turn_id=turn_id,
                    sequence=call.sequence,
                    model_call_sequence=call.model_call_sequence,
                    call_id=call.call_id,
                    name=call.name,
                    arguments=call.arguments,
                    result=call.result,
                    validity=str(call.validity),
                )
                for call in turn.tool_calls
            )
            session.add_all(
                InfrastructureEventRow(
                    id=uuid4(),
                    turn_id=turn_id,
                    sequence=sequence,
                    model_call_sequence=event.model_call_sequence,
                    kind=event.kind,
                    message=event.message,
                    status_code=event.status_code,
                    retry_after_seconds=event.retry_after_seconds,
                    latency_ms=event.latency_ms,
                    possibly_billed=event.possibly_billed,
                    raw_request=event.raw_request,
                    raw_response=event.raw_response,
                )
                for sequence, event in enumerate(turn.infrastructure_events, start=1)
            )

    def finish_game(
        self,
        game_id: UUID,
        outcome: GameOutcome,
        *,
        forfeit_reason: str | None,
        pgn: str,
        finished_at: datetime,
    ) -> None:
        with Session(self._database.engine) as session, session.begin():
            game = session.get_one(GameRow, game_id)
            game.status = "finished"
            game.result = outcome.result
            game.termination = str(outcome.termination)
            game.forfeit_reason = forfeit_reason
            game.pgn = pgn
            game.finished_at = finished_at

    def abort_game(self, game_id: UUID, *, pgn: str, finished_at: datetime) -> None:
        with Session(self._database.engine) as session, session.begin():
            game = session.get_one(GameRow, game_id)
            game.status = "aborted"
            game.pgn = pgn
            game.finished_at = finished_at

    def load_game(self, game_id: UUID) -> GameRow | None:
        """A Game with every Turn and its full trace loaded, for reading."""
        with Session(self._database.engine) as session:
            statement = (
                select(GameRow)
                .where(GameRow.id == game_id)
                .options(
                    selectinload(GameRow.turns).selectinload(TurnRow.model_calls),
                    selectinload(GameRow.turns).selectinload(TurnRow.tool_calls),
                    selectinload(GameRow.turns).selectinload(TurnRow.infrastructure_events),
                )
            )
            return session.scalars(statement).one_or_none()
