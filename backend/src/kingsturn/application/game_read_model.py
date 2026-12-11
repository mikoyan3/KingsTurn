"""The Game read model: a Game with its Turns and their full trace, as they are read back (#105).

CONTEXT.md: Game read model. The one shape a Game is read as, returned by the Game repository port.
The HTTP API and the Export bundle are built from it and do no arithmetic of their own. The totals
are computed here, once: the cost of each Turn and of the Game (unknown if any part is unknown) and
the Price table versions used. The NUL-replaced flags come from storage (ADR-0017).

These are plain immutable values in the vocabulary of CONTEXT.md. They are not the write-side
``TurnRecord`` that the Agent loop builds: the read side carries what storage adds (the NUL flags)
and the Turn totals as they were stored.
"""

from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from uuid import UUID

from kingsturn.domain.chess_rules import IllegalMoveKind, Termination
from kingsturn.domain.games import GameStatus
from kingsturn.domain.harness import Agent
from kingsturn.domain.pricing import total_cost
from kingsturn.domain.turns import (
    ForfeitReason,
    InfrastructureEventKind,
    ToolCallValidity,
    TurnOutcome,
)


@dataclass(frozen=True)
class ModelCallReadModel:
    """One model call of a Turn, with its exact raw request and response."""

    sequence: int
    raw_request: str
    raw_response: str
    input_tokens: int
    output_tokens: int
    reasoning_tokens: int
    latency_ms: int
    retries: int
    finish_reason: str | None
    nul_replaced: bool
    cost_usd: Decimal | None
    """USD, from token counts x Price table. ``None`` when the Model had no price in the table."""
    price_table_version: str | None
    """The Price table version that priced this call; ``None`` exactly when ``cost_usd`` is."""
    reply_text: str | None = None
    """The text the Model wrote in its reply, read from ``raw_response`` (#210); ``None`` when it
    wrote none or the raw response cannot be read."""
    reasoning_text: str | None = None
    """The reasoning text a reasoning Model returned by itself, read from ``raw_response`` (#210);
    ``None`` when it returned none or the raw response cannot be read."""


@dataclass(frozen=True)
class ToolCallReadModel:
    """One tool call of a Turn, in the order the Model asked for it."""

    sequence: int
    model_call_sequence: int
    call_id: str
    name: str
    arguments: str
    result: str
    validity: ToolCallValidity
    nul_replaced: bool
    illegal_move_kind: IllegalMoveKind | None
    """Why the move was rejected; ``None`` for accepted moves, other tools, and calls recorded
    before the kind was stored."""
    notation_mismatch: bool | None
    """On the call that submitted an accepted move: whether its SAN signs contradicted the board
    (ADR-0020). ``None`` for rejected moves, other tools, and calls recorded before it existed."""


@dataclass(frozen=True)
class InfrastructureEventReadModel:
    """A Provider or platform failure during a Turn, never charged to the Agent (ADR-0010)."""

    sequence: int
    model_call_sequence: int | None
    kind: InfrastructureEventKind
    message: str
    status_code: int | None
    retry_after_seconds: float | None
    latency_ms: int
    possibly_billed: bool
    raw_request: str | None
    raw_response: str | None
    nul_replaced: bool


@dataclass(frozen=True)
class TurnReadModel:
    """One Turn and its full trace, with its totals (CONTEXT.md: Turn)."""

    ply: int
    color: str
    agent_id: UUID
    fen_before: str
    turn_message: str
    outcome: TurnOutcome
    move_uci: str | None
    move_san: str | None
    forfeit_reason: ForfeitReason | None
    model_call_count: int
    illegal_move_attempts: int
    malformed_tool_calls: int
    input_tokens: int
    output_tokens: int
    reasoning_tokens: int
    model_calls: tuple[ModelCallReadModel, ...]
    tool_calls: tuple[ToolCallReadModel, ...]
    infrastructure_events: tuple[InfrastructureEventReadModel, ...]
    note_received: str | None = None
    """The Note shown in this Turn message, left by the Agent's previous Turn (#23)."""
    note_written: str | None = None
    """The Note this Turn left for the Agent's next Turn, after any truncation (#23)."""
    note_truncated: bool | None = None
    """Whether ``note_written`` was cut to the Note length; ``None`` without a Note."""

    @property
    def cost_usd(self) -> Decimal | None:
        """Total USD of this Turn's model calls: ``None`` if any call is unpriced, 0 with none."""
        return total_cost(call.cost_usd for call in self.model_calls)


@dataclass(frozen=True)
class TurnInProgressReadModel:
    """The Turn being played in a running Game, as far as it has got (#123).

    Only what the Game viewer lists while it waits: who is playing, how many model calls were made
    and the tool calls so far. It is not a Turn yet: when the Turn ends it is stored as one, and
    this view is gone. The model calls themselves are read from the Turn once it ends.
    """

    ply: int
    color: str
    agent_id: UUID
    model_call_count: int
    tool_calls: tuple[ToolCallReadModel, ...]


@dataclass(frozen=True)
class GameReadModel:
    """A Game: its header, result, PGN and every stored Turn (CONTEXT.md: Game)."""

    id: UUID
    experiment_id: UUID
    white: Agent
    black: Agent
    start_fen: str
    status: GameStatus
    result: str | None
    termination: Termination | None
    forfeit_reason: ForfeitReason | None
    pgn: str | None
    started_at: datetime
    finished_at: datetime | None
    turns: tuple[TurnReadModel, ...]
    turn_in_progress: TurnInProgressReadModel | None = None
    """The Turn being played, while the Game is ``running`` and a Turn has begun; else ``None``.
    Not counted in ``turns`` or in any total (#123)."""
    seed: int | None = None
    """The sampling seed drawn when the Game was queued (#26); ``None`` for older Games."""

    @property
    def cost_usd(self) -> Decimal | None:
        """Total USD of the Game: the sum of its Turn totals, ``None`` if any Turn is unknown."""
        return total_cost(turn.cost_usd for turn in self.turns)

    @property
    def price_table_versions(self) -> list[str]:
        """The distinct Price table versions used by this Game's priced model calls, sorted."""
        return sorted(
            {
                call.price_table_version
                for turn in self.turns
                for call in turn.model_calls
                if call.price_table_version
            }
        )
