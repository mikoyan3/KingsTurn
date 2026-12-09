"""How a Turn is written: its rows, and the Turn in progress as JSON (ADR-0017 NUL replacement).

The write side of the Games adapter (``games.py``); the read side is ``game_reads.py``.
"""

import dataclasses
import json
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from kingsturn.adapters.persistence.repositories.rows import NulSafe
from kingsturn.adapters.persistence.tables import (
    GameRow,
    InfrastructureEventRow,
    ModelCallRow,
    ToolCallRow,
    TurnInProgressRow,
    TurnRow,
)
from kingsturn.domain.chess_rules import IllegalMoveKind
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


def add_event_to_last_turn(session: Session, game: GameRow, event: InfrastructureEvent) -> None:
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


def add_turn_rows(session: Session, game_id: UUID, turn: TurnRecord) -> None:
    """Add a Turn and its model calls, tool calls and infrastructure events to ``session``."""
    turn_id = uuid4()
    # A Note is the Model's own text, so it and the Turn message showing it may hold a NUL
    # (ADR-0017); the tool call that wrote the Note carries the NUL-replaced flag.
    safe = NulSafe()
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


def turn_in_progress_row(game_id: UUID, turn: TurnRecord) -> TurnInProgressRow:
    """The Game's one Turn in progress row: the tool calls so far and the whole record (#131)."""
    return TurnInProgressRow(
        game_id=game_id,
        ply=turn.ply,
        color=turn.color,
        agent_id=turn.agent_id,
        model_call_count=len(turn.model_calls),
        tool_calls=[_tool_call_json(call) for call in turn.tool_calls],
        turn_record=_turn_record_json(turn),
    )


def delete_turn_in_progress(session: Session, game_id: UUID) -> None:
    session.execute(delete(TurnInProgressRow).where(TurnInProgressRow.game_id == game_id))


# Model and Provider text can contain NUL; every such field goes through ``NulSafe`` (ADR-0017).


def _model_call_row(turn_id: UUID, call: ModelCallRecord) -> ModelCallRow:
    safe = NulSafe()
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
    safe = NulSafe()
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
    safe = NulSafe()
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


def turn_record_from_json(text: str) -> TurnRecord:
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


def _event_row(turn_id: UUID, sequence: int, event: InfrastructureEvent) -> InfrastructureEventRow:
    safe = NulSafe()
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
