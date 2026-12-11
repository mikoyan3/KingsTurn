"""How a Game is read: its rows become the Game read model, or what the stale-Game sweep needs.

The read side of the Games adapter (``games.py``); the write side is ``turn_rows.py``.
"""

import logging

from kingsturn.adapters.persistence.repositories.rows import agent_from_row
from kingsturn.adapters.persistence.repositories.turn_rows import turn_record_from_json
from kingsturn.adapters.persistence.tables import (
    GameRow,
    ModelCallRow,
    TurnInProgressRow,
    TurnRow,
)
from kingsturn.adapters.providers.reply_texts import reply_texts
from kingsturn.application.game_read_model import (
    GameReadModel,
    InfrastructureEventReadModel,
    ModelCallReadModel,
    ToolCallReadModel,
    TurnInProgressReadModel,
    TurnReadModel,
)
from kingsturn.application.ports.games import RunningGame
from kingsturn.domain.chess_rules import IllegalMoveKind, Termination
from kingsturn.domain.games import GameStatus
from kingsturn.domain.harness import ToolCallProtocol
from kingsturn.domain.turns import (
    ForfeitReason,
    InfrastructureEventKind,
    ToolCallValidity,
    TurnOutcome,
    TurnRecord,
)

logger = logging.getLogger(__name__)


def game_read_model(game: GameRow) -> GameReadModel:
    """The read model of a Game row with its Turns loaded. The only place rows become reads."""
    white, black = agent_from_row(game.white_agent), agent_from_row(game.black_agent)
    # How each Agent asks for its Tools decides which part of a reply is its words (#210).
    protocols = {agent.id: agent.harness.tool_call_protocol for agent in (white, black)}
    return GameReadModel(
        id=game.id,
        experiment_id=game.experiment_id,
        white=white,
        black=black,
        start_fen=game.start_fen,
        status=GameStatus(game.status),
        result=game.result,
        termination=None if game.termination is None else Termination(game.termination),
        forfeit_reason=None if game.forfeit_reason is None else ForfeitReason(game.forfeit_reason),
        pgn=game.pgn,
        started_at=game.started_at,
        finished_at=game.finished_at,
        turns=tuple(_turn_read_model(turn, protocols[turn.agent_id]) for turn in game.turns),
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


def _turn_read_model(turn: TurnRow, protocol: ToolCallProtocol) -> TurnReadModel:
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
        model_calls=tuple(_model_call_read_model(call, protocol) for call in turn.model_calls),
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


def _model_call_read_model(call: ModelCallRow, protocol: ToolCallProtocol) -> ModelCallReadModel:
    """A model call row as read, with the Model's words read from its raw response (#210)."""
    texts = reply_texts(call.raw_response, protocol)
    return ModelCallReadModel(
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
        reply_text=texts.reply,
        reasoning_text=texts.reasoning,
    )


def running_game(game: GameRow) -> RunningGame:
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
        return turn_record_from_json(saved.turn_record)
    except (ValueError, TypeError, KeyError):
        logger.warning("Unreadable Turn in progress of Game %s; ignored", game.id, exc_info=True)
        return None
