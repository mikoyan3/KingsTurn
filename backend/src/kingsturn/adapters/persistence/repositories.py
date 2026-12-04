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
from kingsturn.domain.turns import (
    InfrastructureEvent,
    ModelCallRecord,
    ToolCallRecord,
    TurnRecord,
)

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
            session.add_all(_model_call_row(turn_id, call) for call in turn.model_calls)
            session.add_all(_tool_call_row(turn_id, call) for call in turn.tool_calls)
            session.add_all(
                _event_row(turn_id, sequence, event)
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
    )


def _event_row(turn_id: UUID, sequence: int, event: InfrastructureEvent) -> InfrastructureEventRow:
    safe = _NulSafe()
    return InfrastructureEventRow(
        id=uuid4(),
        turn_id=turn_id,
        sequence=sequence,
        model_call_sequence=event.model_call_sequence,
        kind=event.kind,
        message=safe(event.message),
        status_code=event.status_code,
        retry_after_seconds=event.retry_after_seconds,
        latency_ms=event.latency_ms,
        possibly_billed=event.possibly_billed,
        raw_request=safe.optional(event.raw_request),
        raw_response=safe.optional(event.raw_response),
        nul_replaced=safe.replaced,
    )
