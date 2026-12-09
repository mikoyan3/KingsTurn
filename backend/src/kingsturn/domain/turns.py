"""What a Turn records: its outcome, every model call, tool call and infrastructure event.

This trace is the primary research data of the thesis (CONTEXT.md: Turn).
"""

from dataclasses import dataclass, field
from decimal import Decimal
from enum import StrEnum
from uuid import UUID

import chess

from kingsturn.domain.chess_rules import IllegalMoveKind
from kingsturn.domain.harness import Agent
from kingsturn.domain.sides import color_name


class TurnOutcome(StrEnum):
    """How a Turn ended."""

    MOVE = "move"
    FORFEIT = "forfeit"
    # The Provider or KingsTurn failed; nobody is charged and the Game ends without a result.
    ABORTED = "aborted"


class ForfeitReason(StrEnum):
    """Which Turn budget limit a Forfeit exceeded."""

    ILLEGAL_MOVE_LIMIT = "illegal_move_limit"
    MALFORMED_TOOL_CALL_LIMIT = "malformed_tool_call_limit"
    MODEL_CALL_LIMIT = "model_call_limit"


class ToolCallValidity(StrEnum):
    """What a tool call counted as."""

    VALID = "valid"
    ILLEGAL_MOVE = "illegal_move"
    MALFORMED = "malformed"
    # Requested after the Turn had already ended (e.g. a second submit_move in the same reply).
    SKIPPED = "skipped"


class InfrastructureEventKind(StrEnum):
    """What failed: the kind stored with every Infrastructure event (CONTEXT.md).

    The values are the strings already stored and served; they must not change, as there is no
    migration for them.
    """

    PROVIDER_UNAVAILABLE = "provider_unavailable"
    """The Provider was rate limited, failed or timed out, and retries ran out (ADR-0016)."""
    REQUEST_REJECTED = "request_rejected"
    """The Provider refused the request itself; retrying would not help."""
    NOT_CONFIGURED = "not_configured"
    """The Model client is missing the configuration it needs to call the Provider."""
    TRANSIENT_FAILURE = "transient_failure"
    """A failed attempt that was retried; the call that followed may have succeeded."""
    INTERNAL_ERROR = "internal_error"
    """A fault in KingsTurn itself (a bug, a tool server crash), not in the Provider (#54)."""
    ORPHANED = "orphaned"
    """The Game was still running when its worker died or stopped (ADR-0016)."""


@dataclass(frozen=True)
class ModelCallRecord:
    """One model call that got a response, with its exact raw request and response."""

    sequence: int
    raw_request: str
    raw_response: str
    input_tokens: int
    output_tokens: int
    reasoning_tokens: int
    latency_ms: int
    retries: int
    finish_reason: str | None
    # What the call cost and which Price table version priced it; both None when the Model had no
    # price in the table (the Turn is not failed for that).
    cost_usd: Decimal | None = None
    price_table_version: str | None = None


@dataclass(frozen=True)
class ToolCallRecord:
    """One tool call, in the order the Model asked for it within the Turn."""

    sequence: int
    model_call_sequence: int
    call_id: str
    name: str
    arguments: str
    result: str
    validity: ToolCallValidity
    illegal_move_kind: IllegalMoveKind | None = None
    """Why the move was rejected; ``None`` unless ``validity`` is ``ILLEGAL_MOVE`` (and for rows
    recorded before the kind was stored)."""
    notation_mismatch: bool | None = None
    """On the call that submitted an accepted move: whether a SAN capture, check or mate sign in it
    contradicted the board (ADR-0020). ``None`` for every other call and for rows recorded before
    it was stored."""


# How much of an internal error's message an infrastructure event keeps (#59, ADR-0016).
MAX_INTERNAL_ERROR_CHARS = 500


@dataclass(frozen=True)
class InfrastructureEvent:
    """A Provider or platform failure. Never charged to the Agent (ADR-0010)."""

    kind: InfrastructureEventKind
    message: str
    model_call_sequence: int | None = None
    status_code: int | None = None
    retry_after_seconds: float | None = None
    latency_ms: int = 0
    possibly_billed: bool = False
    raw_request: str | None = None
    raw_response: str | None = None

    @classmethod
    def internal_error(cls, error: Exception) -> "InfrastructureEvent":
        """A fault in KingsTurn itself (a bug, a tool server crash), not the Provider (#54).

        An exception group with a single member (async task groups wrap errors in one) is reported
        as that member, so the event names the real cause.

        The message is cut to ``MAX_INTERNAL_ERROR_CHARS`` (#59): an exception's text can be a whole
        SQL statement or response body. The full text and traceback go to the log, not the trace.
        """
        cause: BaseException = error
        while isinstance(cause, BaseExceptionGroup) and len(cause.exceptions) == 1:
            cause = cause.exceptions[0]
        text = str(cause)
        if len(text) > MAX_INTERNAL_ERROR_CHARS:
            text = f"{text[:MAX_INTERNAL_ERROR_CHARS]} … [truncated: {len(text)} characters in all]"
        return cls(
            kind=InfrastructureEventKind.INTERNAL_ERROR,
            message=f"{type(cause).__name__}: {text}",
        )


@dataclass(slots=True)
class TurnRecord:
    """One Turn of one Player, built up by the Agent loop."""

    ply: int
    color: str
    agent_id: UUID
    fen_before: str
    turn_message: str
    outcome: TurnOutcome | None = None
    note_received: str | None = None
    """The Note the Agent's previous Turn left, shown in this Turn message (#23)."""
    move_uci: str | None = None
    move_san: str | None = None
    forfeit_reason: ForfeitReason | None = None
    model_calls: list[ModelCallRecord] = field(default_factory=list)
    tool_calls: list[ToolCallRecord] = field(default_factory=list)
    infrastructure_events: list[InfrastructureEvent] = field(default_factory=list)
    note_written: str | None = None
    """The Note this Turn left for the Agent's next Turn (the last one written), if any (#23)."""
    note_truncated: bool | None = None
    """Whether ``note_written`` was cut to the Turn budget's Note length; ``None`` without one."""

    def abort(self, event: InfrastructureEvent) -> None:
        """End the Turn without a move or a Forfeit, because of ``event`` (ADR-0016)."""
        self.infrastructure_events.append(event)
        self.outcome = TurnOutcome.ABORTED
        self.move_uci = None
        self.move_san = None
        self.forfeit_reason = None

    @property
    def illegal_move_attempts(self) -> int:
        return self._count(ToolCallValidity.ILLEGAL_MOVE)

    @property
    def malformed_tool_calls(self) -> int:
        return self._count(ToolCallValidity.MALFORMED)

    @property
    def input_tokens(self) -> int:
        return sum(call.input_tokens for call in self.model_calls)

    @property
    def output_tokens(self) -> int:
        return sum(call.output_tokens for call in self.model_calls)

    @property
    def reasoning_tokens(self) -> int:
        return sum(call.reasoning_tokens for call in self.model_calls)

    def _count(self, validity: ToolCallValidity) -> int:
        return sum(1 for call in self.tool_calls if call.validity == validity)


def start_turn(
    agent: Agent, board: chess.Board, turn_message: str = "", note_received: str | None = None
) -> TurnRecord:
    """A Turn record for ``agent``, the side to move in ``board``, before anything has happened.

    The one place that says which ply and colour a Turn is, and from which position (the Agent loop,
    the Game runner and the stale-Game sweep all start their records here).
    """
    return TurnRecord(
        ply=board.ply() + 1,
        color=color_name(board.turn),
        agent_id=agent.id,
        fen_before=board.fen(),
        turn_message=turn_message,
        note_received=note_received,
    )
