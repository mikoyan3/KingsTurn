"""ORM tables: configuration (Experiments, Harness versions, Agents) and played Games with traces.

Raw model requests and responses are ``Text`` columns, stored exactly as sent and received.
One module, so that importing it registers every table (``migrations/env.py``).
"""

from datetime import datetime
from decimal import Decimal
from typing import TypedDict
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Identity,
    Integer,
    Numeric,
    String,
    Table,
    Text,
    UniqueConstraint,
    Uuid,
    false,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from kingsturn.adapters.persistence.orm import Base
from kingsturn.application.ports.games import MAX_IDEMPOTENCY_KEY_CHARS
from kingsturn.domain.experiments import MAX_EXPERIMENT_NAME_CHARS
from kingsturn.domain.harness import (
    MAX_AGENT_NAME_CHARS,
    MAX_HARNESS_VERSION_NAME_CHARS,
    ReasoningEffort,
)

experiment_agents = Table(
    "experiment_agents",
    Base.metadata,
    Column("experiment_id", ForeignKey("experiments.id"), primary_key=True),
    Column("agent_id", ForeignKey("agents.id"), primary_key=True),
)


class ExperimentRow(Base):
    __tablename__ = "experiments"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(MAX_EXPERIMENT_NAME_CHARS), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # The version of the Opening suite its Game pairs start from (#26, domain/opening_suite.py).
    opening_suite: Mapped[str] = mapped_column(String(32), server_default="v1")
    # The Experiment's Spending cap on model-token spend, USD (#27, CONTEXT.md: Spending cap).
    spending_cap_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), server_default="10")
    agents: Mapped[list["AgentRow"]] = relationship(
        secondary=experiment_agents, order_by="AgentRow.id"
    )


class HarnessVersionRow(Base):
    __tablename__ = "harness_versions"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(MAX_HARNESS_VERSION_NAME_CHARS), unique=True)
    system_prompt: Mapped[str] = mapped_column(Text)
    turn_message_template: Mapped[str] = mapped_column(Text)
    no_tool_call_reminder: Mapped[str] = mapped_column(Text)
    tool_set: Mapped[str] = mapped_column(String(64))
    # The Tools it offers, in order (#220). NULL only in a row the release before this column wrote
    # (ADR-0018): its Tools are those of its ``tool_set``.
    tools: Mapped[list[str] | None] = mapped_column(ARRAY(Text))
    tool_call_protocol: Mapped[str] = mapped_column(String(16))
    temperature: Mapped[float | None] = mapped_column(Float)
    reasoning_effort: Mapped[ReasoningEffort | None] = mapped_column(String(16))
    max_model_calls: Mapped[int] = mapped_column(Integer)
    max_output_tokens: Mapped[int] = mapped_column(Integer)
    max_illegal_move_attempts: Mapped[int] = mapped_column(Integer)
    max_malformed_tool_calls: Mapped[int] = mapped_column(Integer)
    max_note_chars: Mapped[int] = mapped_column(Integer)
    # The Explanation sentence it asks with (#222); NULL: it asks for no Explanation.
    explanation_sentence_version: Mapped[int | None] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # Lineage (#28): the version this one was made from, and the "what changed and why" note.
    based_on_id: Mapped[UUID | None] = mapped_column(ForeignKey("harness_versions.id"))
    change_note: Mapped[str | None] = mapped_column(Text)


class AgentRow(Base):
    __tablename__ = "agents"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(MAX_AGENT_NAME_CHARS), unique=True)
    model: Mapped[str] = mapped_column(String(200))
    harness_version_id: Mapped[UUID] = mapped_column(ForeignKey("harness_versions.id"))
    harness_version: Mapped[HarnessVersionRow] = relationship(lazy="joined")


class GameRow(Base):
    __tablename__ = "games"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    experiment_id: Mapped[UUID] = mapped_column(ForeignKey("experiments.id"), index=True)
    white_agent_id: Mapped[UUID] = mapped_column(ForeignKey("agents.id"))
    black_agent_id: Mapped[UUID] = mapped_column(ForeignKey("agents.id"))
    start_fen: Mapped[str] = mapped_column(String(100))
    # A GameStatus value. ``started_at`` is when the Game was queued, then when a worker claimed it.
    status: Mapped[str] = mapped_column(String(16))
    result: Mapped[str | None] = mapped_column(String(8))
    termination: Mapped[str | None] = mapped_column(String(32))
    forfeit_reason: Mapped[str | None] = mapped_column(String(32))
    pgn: Mapped[str | None] = mapped_column(Text)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Insertion order, numbered by the database: breaks ties between Games queued at the same
    # time, so a batch of Game pairs is claimed in the order it was queued (#26).
    queue_number: Mapped[int] = mapped_column(BigInteger, Identity(always=True))
    # The sampling seed drawn when the Game was queued (#26); NULL for Games queued before.
    seed: Mapped[int | None] = mapped_column(BigInteger)

    white_agent: Mapped[AgentRow] = relationship(foreign_keys=[white_agent_id], lazy="joined")
    black_agent: Mapped[AgentRow] = relationship(foreign_keys=[black_agent_id], lazy="joined")
    turns: Mapped[list["TurnRow"]] = relationship(order_by="TurnRow.ply")
    turn_in_progress: Mapped["TurnInProgressRow | None"] = relationship()


class QueueControlRow(Base):
    """The Game queue's stored controls: whether the worker stops after the current Game (#26), and
    until when no Game runner job is started for queued Games (#35; read by ``game_runner_demand``).

    At most one row (``id`` 1), written on first use. No row reads as "not stopping".
    """

    __tablename__ = "queue_control"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    stop_requested: Mapped[bool] = mapped_column(Boolean)
    runner_paused_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class IdempotencyKeyRow(Base):
    """A queueing request's idempotency key and the Games it queued (#166, ADR-0031).

    Written in the transaction that queues the Games, and kept for good. ``request_fingerprint``
    is what the request asked for, so a key reused for another request is refused.
    """

    __tablename__ = "idempotency_keys"

    key: Mapped[str] = mapped_column(String(MAX_IDEMPOTENCY_KEY_CHARS), primary_key=True)
    request_fingerprint: Mapped[str] = mapped_column(String(64))
    # In the order the request queued them: the first response is rebuilt from them.
    game_ids: Mapped[list[UUID]] = mapped_column(ARRAY(Uuid))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class StoredToolCall(TypedDict):
    """A tool call of the Turn in progress as its JSON object: the ``ToolCallRow`` fields."""

    sequence: int
    model_call_sequence: int
    call_id: str
    name: str
    arguments: str
    result: str
    validity: str
    nul_replaced: bool
    illegal_move_kind: str | None
    notation_mismatch: bool | None


class TurnInProgressRow(Base):
    """The Turn being played in a running Game, as far as it has got (#123).

    At most one per Game, replaced after every model call and tool call, and deleted in the same
    transaction that stores the Turn or closes the Game. Transient: never exported or analysed (the
    stored Turn is the record), so its tool calls are one JSON list rather than rows.
    """

    __tablename__ = "turns_in_progress"

    game_id: Mapped[UUID] = mapped_column(ForeignKey("games.id"), primary_key=True)
    ply: Mapped[int] = mapped_column(Integer)
    color: Mapped[str] = mapped_column(String(5))
    agent_id: Mapped[UUID] = mapped_column(ForeignKey("agents.id"))
    model_call_count: Mapped[int] = mapped_column(Integer)
    # Text is NUL-replaced (ADR-0017).
    tool_calls: Mapped[list[StoredToolCall]] = mapped_column(JSONB)
    # The whole Turn record as JSON text, for the stale-Game sweep to store as the aborted Turn
    # (#131). Text, not JSONB: JSON writes NUL as an escape sequence, which text accepts, so NUL
    # survives until the Turn is stored, and is replaced and flagged there (ADR-0017). NULL in rows
    # written by the #123 release.
    turn_record: Mapped[str | None] = mapped_column(Text)


class TurnRow(Base):
    __tablename__ = "turns"
    __table_args__ = (UniqueConstraint("game_id", "ply"),)

    id: Mapped[UUID] = mapped_column(primary_key=True)
    game_id: Mapped[UUID] = mapped_column(ForeignKey("games.id"))
    ply: Mapped[int] = mapped_column(Integer)
    color: Mapped[str] = mapped_column(String(5))
    agent_id: Mapped[UUID] = mapped_column(ForeignKey("agents.id"))
    fen_before: Mapped[str] = mapped_column(String(100))
    turn_message: Mapped[str] = mapped_column(Text)
    # The Note shown in this Turn message, and the one it left (#23); NULL without one.
    note_received: Mapped[str | None] = mapped_column(Text)
    note_written: Mapped[str | None] = mapped_column(Text)
    note_truncated: Mapped[bool | None] = mapped_column()
    # A TurnOutcome value.
    outcome: Mapped[str] = mapped_column(String(16))
    move_uci: Mapped[str | None] = mapped_column(String(8))
    move_san: Mapped[str | None] = mapped_column(String(16))
    forfeit_reason: Mapped[str | None] = mapped_column(String(32))
    model_call_count: Mapped[int] = mapped_column(Integer)
    illegal_move_attempts: Mapped[int] = mapped_column(Integer)
    malformed_tool_calls: Mapped[int] = mapped_column(Integer)
    input_tokens: Mapped[int] = mapped_column(Integer)
    output_tokens: Mapped[int] = mapped_column(Integer)
    reasoning_tokens: Mapped[int] = mapped_column(Integer)

    model_calls: Mapped[list["ModelCallRow"]] = relationship(order_by="ModelCallRow.sequence")
    tool_calls: Mapped[list["ToolCallRow"]] = relationship(order_by="ToolCallRow.sequence")
    infrastructure_events: Mapped[list["InfrastructureEventRow"]] = relationship(
        order_by="InfrastructureEventRow.sequence"
    )


class ModelCallRow(Base):
    __tablename__ = "model_calls"
    __table_args__ = (UniqueConstraint("turn_id", "sequence"),)

    id: Mapped[UUID] = mapped_column(primary_key=True)
    turn_id: Mapped[UUID] = mapped_column(ForeignKey("turns.id"))
    sequence: Mapped[int] = mapped_column(Integer)
    raw_request: Mapped[str] = mapped_column(Text)
    raw_response: Mapped[str] = mapped_column(Text)
    input_tokens: Mapped[int] = mapped_column(Integer)
    output_tokens: Mapped[int] = mapped_column(Integer)
    reasoning_tokens: Mapped[int] = mapped_column(Integer)
    latency_ms: Mapped[int] = mapped_column(Integer)
    retries: Mapped[int] = mapped_column(Integer)
    # From the Provider, so of any length (#354).
    finish_reason: Mapped[str | None] = mapped_column(Text)
    # NUL characters (Postgres text rejects them) were replaced by U+2400 before storage (ADR-0017).
    nul_replaced: Mapped[bool] = mapped_column(server_default=false())
    # USD from token counts x Price table; both NULL if the Model had no price (#67).
    cost_usd: Mapped[Decimal | None] = mapped_column(Numeric(18, 10))
    price_table_version: Mapped[str | None] = mapped_column(String(32))


class ToolCallRow(Base):
    __tablename__ = "tool_calls"
    __table_args__ = (UniqueConstraint("turn_id", "sequence"),)

    id: Mapped[UUID] = mapped_column(primary_key=True)
    turn_id: Mapped[UUID] = mapped_column(ForeignKey("turns.id"))
    sequence: Mapped[int] = mapped_column(Integer)
    model_call_sequence: Mapped[int] = mapped_column(Integer)
    # From the Model and its Provider, so of any length (#354).
    call_id: Mapped[str] = mapped_column(Text)
    name: Mapped[str] = mapped_column(Text)
    arguments: Mapped[str] = mapped_column(Text)
    result: Mapped[str] = mapped_column(Text)
    # A ToolCallValidity value.
    validity: Mapped[str] = mapped_column(String(16))
    # NUL characters (Postgres text rejects them) were replaced by U+2400 before storage (ADR-0017).
    nul_replaced: Mapped[bool] = mapped_column(server_default=false())
    # The Illegal move kind of a rejected move; NULL for every other call and for rows recorded
    # before it was stored (#79).
    illegal_move_kind: Mapped[str | None] = mapped_column(Text)
    # On the call that submitted an accepted move: did a SAN x/+/# sign contradict the board
    # (ADR-0020)? NULL for every other call and for rows recorded before it was stored (#77).
    notation_mismatch: Mapped[bool | None] = mapped_column()


class InfrastructureEventRow(Base):
    __tablename__ = "infrastructure_events"
    __table_args__ = (UniqueConstraint("turn_id", "sequence"),)

    id: Mapped[UUID] = mapped_column(primary_key=True)
    turn_id: Mapped[UUID] = mapped_column(ForeignKey("turns.id"))
    sequence: Mapped[int] = mapped_column(Integer)
    model_call_sequence: Mapped[int | None] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(String(32))
    message: Mapped[str] = mapped_column(Text)
    status_code: Mapped[int | None] = mapped_column(Integer)
    retry_after_seconds: Mapped[float | None] = mapped_column(Float)
    latency_ms: Mapped[int] = mapped_column(Integer)
    possibly_billed: Mapped[bool] = mapped_column()
    raw_request: Mapped[str | None] = mapped_column(Text)
    raw_response: Mapped[str | None] = mapped_column(Text)
    # NUL characters (Postgres text rejects them) were replaced by U+2400 before storage (ADR-0017).
    nul_replaced: Mapped[bool] = mapped_column(server_default=false())


class EvaluationRow(Base):
    """One Evaluation set of a Game (#125): the Referee settings and Engine it was made with.

    A set is only ever inserted; re-evaluating a Game adds a new set (research design §11).
    """

    __tablename__ = "evaluations"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    game_id: Mapped[UUID] = mapped_column(ForeignKey("games.id"), index=True)
    engine: Mapped[str] = mapped_column(String(100))
    nodes: Mapped[int] = mapped_column(BigInteger)
    hash_mb: Mapped[int] = mapped_column(Integer)
    threads: Mapped[int] = mapped_column(Integer)
    multipv: Mapped[int] = mapped_column(Integer)
    metric_definitions_version: Mapped[str] = mapped_column(String(16))
    evaluated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    moves: Mapped[list["MoveEvaluationRow"]] = relationship(order_by="MoveEvaluationRow.ply")


class MoveEvaluationRow(Base):
    """One judged Move of an Evaluation set. Each Evaluation is split into centipawns or mate.

    ``best_*``/``second_*`` are the Referee's lines before the Move (mover's view); ``after_*`` is
    the Evaluation after it (opponent's view). Winning chances are from the mover's view.
    """

    __tablename__ = "move_evaluations"

    evaluation_id: Mapped[UUID] = mapped_column(ForeignKey("evaluations.id"), primary_key=True)
    ply: Mapped[int] = mapped_column(Integer, primary_key=True)
    color: Mapped[str] = mapped_column(String(5))
    move_uci: Mapped[str] = mapped_column(String(5))
    best_move_uci: Mapped[str] = mapped_column(String(5))
    best_centipawns: Mapped[int | None] = mapped_column(Integer)
    best_mate: Mapped[int | None] = mapped_column(Integer)
    second_move_uci: Mapped[str | None] = mapped_column(String(5))
    second_centipawns: Mapped[int | None] = mapped_column(Integer)
    second_mate: Mapped[int | None] = mapped_column(Integer)
    after_centipawns: Mapped[int | None] = mapped_column(Integer)
    after_mate: Mapped[int | None] = mapped_column(Integer)
    move_class: Mapped[str] = mapped_column(String(16))
    winning_chances_before: Mapped[float] = mapped_column(Float)
    winning_chances_after: Mapped[float] = mapped_column(Float)
    loss: Mapped[float] = mapped_column(Float)
    centipawn_loss: Mapped[int] = mapped_column(Integer)
    accuracy: Mapped[float] = mapped_column(Float)
