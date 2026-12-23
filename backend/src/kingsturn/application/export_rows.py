"""The rows of an Export bundle: one per Move, Turn, tool call and model call of a Game (#34).

Each row is a dict in the order of its file's columns, which ``docs/thesis/experiments.md``
documents. Every row starts with the same ``_TURN_KEY`` columns, so the files join on ``game_id``
and ``ply`` and each can be grouped by Agent, Model or Harness version alone. A changed column is a
new ``EXPORT_BUNDLE_FORMAT`` (``export_configuration.py``).
"""

from collections.abc import Iterator
from decimal import Decimal

import chess

from kingsturn.application.game_read_model import GameReadModel, TurnReadModel
from kingsturn.domain.evaluations import EvaluatedMove, EvaluationSet
from kingsturn.domain.game_phases import game_phase
from kingsturn.domain.sides import color_name

type Cell = str | int | float | Decimal | None
type Row = dict[str, Cell]

_TURN_KEY = (
    "game_id",
    "game_status",
    "ply",
    "move_number",
    "color",
    "agent_id",
    "agent",
    "model",
    "harness_version",
)
MOVE_COLUMNS = (
    *_TURN_KEY,
    "fen_before",
    "game_phase",
    "move_uci",
    "move_san",
    "best_move_uci",
    "best_centipawns",
    "best_mate",
    "second_move_uci",
    "second_centipawns",
    "second_mate",
    "after_centipawns",
    "after_mate",
    "move_class",
    "winning_chances_before",
    "winning_chances_after",
    "loss",
    "centipawn_loss",
    "accuracy",
)
TURN_COLUMNS = (
    *_TURN_KEY,
    "fen_before",
    "turn_message",
    "outcome",
    "move_uci",
    "move_san",
    "forfeit_reason",
    "model_calls",
    "tool_calls",
    "illegal_move_attempts",
    "malformed_tool_calls",
    "input_tokens",
    "output_tokens",
    "reasoning_tokens",
    "latency_ms",
    "cost_usd",
    "note_received",
    "note_written",
    "note_truncated",
    "infrastructure_events",
)
TOOL_CALL_COLUMNS = (
    *_TURN_KEY,
    "sequence",
    "model_call_sequence",
    "call_id",
    "name",
    "arguments",
    "result",
    "validity",
    "illegal_move_kind",
    "notation_mismatch",
    "nul_replaced",
)


def move_rows(game: GameReadModel, evaluation: EvaluationSet | None) -> Iterator[Row]:
    """One row per Move; its judgement columns are missing if the Game has no Evaluation set."""
    judged = {} if evaluation is None else {move.ply: move for move in evaluation.moves}
    for turn in game.turns:
        if turn.move_uci is None:
            continue
        row = {
            **_turn_key(game, turn),
            "fen_before": turn.fen_before,
            "game_phase": game_phase(turn.fen_before),
            "move_uci": turn.move_uci,
            "move_san": turn.move_san,
        }
        yield row | _judgement(judged[turn.ply]) if judged else row


def turn_rows(game: GameReadModel) -> Iterator[Row]:
    """One row per Turn, forfeited and aborted ones too.

    ``infrastructure_events`` are the kinds of its Infrastructure events in order, space-separated.
    """
    for turn in game.turns:
        yield {
            **_turn_key(game, turn),
            "fen_before": turn.fen_before,
            "turn_message": turn.turn_message,
            "outcome": turn.outcome,
            "move_uci": turn.move_uci,
            "move_san": turn.move_san,
            "forfeit_reason": turn.forfeit_reason,
            "model_calls": turn.model_call_count,
            "tool_calls": len(turn.tool_calls),
            "illegal_move_attempts": turn.illegal_move_attempts,
            "malformed_tool_calls": turn.malformed_tool_calls,
            "input_tokens": turn.input_tokens,
            "output_tokens": turn.output_tokens,
            "reasoning_tokens": turn.reasoning_tokens,
            "latency_ms": sum(call.latency_ms for call in turn.model_calls),
            "cost_usd": turn.cost_usd,
            "note_received": turn.note_received,
            "note_written": turn.note_written,
            "note_truncated": turn.note_truncated,
            "infrastructure_events": " ".join(event.kind for event in turn.infrastructure_events),
        }


def tool_call_rows(game: GameReadModel) -> Iterator[Row]:
    """One row per tool call, skipped ones too."""
    for turn in game.turns:
        for call in turn.tool_calls:
            yield {
                **_turn_key(game, turn),
                "sequence": call.sequence,
                "model_call_sequence": call.model_call_sequence,
                "call_id": call.call_id,
                "name": call.name,
                "arguments": call.arguments,
                "result": call.result,
                "validity": call.validity,
                "illegal_move_kind": call.illegal_move_kind,
                "notation_mismatch": call.notation_mismatch,
                "nul_replaced": call.nul_replaced,
            }


def model_call_rows(game: GameReadModel) -> Iterator[Row]:
    """One row per answered model call, with its raw request and response as they were stored."""
    for turn in game.turns:
        for call in turn.model_calls:
            yield {
                **_turn_key(game, turn),
                "sequence": call.sequence,
                "input_tokens": call.input_tokens,
                "output_tokens": call.output_tokens,
                "reasoning_tokens": call.reasoning_tokens,
                "latency_ms": call.latency_ms,
                "retries": call.retries,
                "finish_reason": call.finish_reason,
                "cost_usd": call.cost_usd,
                "price_table_version": call.price_table_version,
                "nul_replaced": call.nul_replaced,
                "raw_request": call.raw_request,
                "raw_response": call.raw_response,
            }


def _turn_key(game: GameReadModel, turn: TurnReadModel) -> Row:
    agent = game.white if turn.color == color_name(chess.WHITE) else game.black
    return {
        "game_id": str(game.id),
        "game_status": game.status,
        "ply": turn.ply,
        "move_number": chess.Board(turn.fen_before).fullmove_number,
        "color": turn.color,
        "agent_id": str(agent.id),
        "agent": agent.name,
        "model": agent.model,
        "harness_version": agent.harness.name,
    }


def _judgement(move: EvaluatedMove) -> Row:
    second, judgement = move.second_evaluation, move.judgement
    return {
        "best_move_uci": move.best_move_uci,
        "best_centipawns": move.best_evaluation.centipawns,
        "best_mate": move.best_evaluation.mate,
        "second_move_uci": move.second_move_uci,
        "second_centipawns": None if second is None else second.centipawns,
        "second_mate": None if second is None else second.mate,
        "after_centipawns": move.evaluation_after.centipawns,
        "after_mate": move.evaluation_after.mate,
        "move_class": judgement.move_class,
        "winning_chances_before": judgement.winning_chances_before,
        "winning_chances_after": judgement.winning_chances_after,
        "loss": judgement.loss,
        "centipawn_loss": judgement.centipawn_loss,
        "accuracy": judgement.accuracy,
    }
