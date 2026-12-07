"""The Tools of one Turn, written once as plain functions over the Game state (ADR-0012).

The MCP adapter serves these methods. Each one classifies its own call and returns the Tool call
outcome (CONTEXT.md): the Agent loop records it and never reads state left behind here.
``run_tool_call`` classifies the calls that never reach a Tool as Malformed tool calls.
"""

import json
from collections.abc import Mapping
from typing import Any

import chess

from kingsturn.application.ports.tools import ServerRefusal, ToolSession
from kingsturn.application.tool_call_outcome import (
    AcceptedMove,
    IllegalMoveAttempt,
    MalformedToolCall,
    ToolCallOutcome,
)
from kingsturn.domain.chess_rules import MoveRejected, read_move

MALFORMED = "Malformed tool call: "


async def run_tool_call(session: ToolSession, name: str, raw_arguments: str) -> ToolCallOutcome:
    """Run one tool call the Model asked for and return its outcome.

    The Model's raw argument text is checked here, once, for every session. A call to a Tool that
    is not offered, with arguments that are not a JSON object, or refused by the server never runs
    and is a Malformed tool call whose text names the problem (CONTEXT.md).
    """
    offered = [function.name for function in session.functions]
    if name not in offered:
        return _malformed(f"there is no tool named {name}. Available tools: {', '.join(offered)}.")
    arguments = _json_object(raw_arguments)
    if arguments is None:
        return _malformed("the arguments are not a JSON object.")
    outcome = await session.call(name, arguments)
    if isinstance(outcome, ServerRefusal):
        return _malformed(outcome.content)
    return outcome


def _malformed(reason: str) -> MalformedToolCall:
    return MalformedToolCall(result=f"{MALFORMED}{reason}", reason=reason)


def _json_object(text: str) -> Mapping[str, Any] | None:
    try:
        value = json.loads(text)
    except json.JSONDecodeError:
        return None
    return value if isinstance(value, dict) else None


class TurnTools:
    """Tool functions bound to the position of one Turn."""

    def __init__(self, board: chess.Board) -> None:
        self._board = board.copy()

    def submit_move(self, move: str) -> ToolCallOutcome:
        """Submit a move in SAN or UCI. A legal move ends the Turn."""
        try:
            chosen = read_move(self._board, move)
        except MoveRejected as rejected:
            return IllegalMoveAttempt(
                result=f"Illegal move: {rejected.reason}",
                reason=rejected.reason,
                kind=rejected.kind,
            )
        san = self._board.san(chosen.move)
        return AcceptedMove(
            result=f"Move accepted: {san}.",
            move=chosen.move,
            san=san,
            notation_mismatch=chosen.notation_mismatch,
        )
