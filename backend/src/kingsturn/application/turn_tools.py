"""The Tools of one Turn, written once as plain functions over the Game state (ADR-0012).

The MCP adapter serves these methods. Each one classifies its own call and returns the Tool call
outcome (CONTEXT.md): the Agent loop records it and never reads state left behind here.
``run_tool_call`` classifies the calls that never reach a Tool as Malformed tool calls.

Besides ``submit_move``, the Observe Tools (``get_board``, ``get_legal_moves``,
``get_move_history``, ``get_game_state``) and Calculate Tools (``try_move``, ``get_square_info``)
are valid calls that change nothing about the Turn. Their output follows the giveaway rule
(ADR-0009): it is computed from the rules of chess and the current Game only, never by an engine.
Their exact text is part of the Tool set version (docs/thesis/experiments.md), so all of it is
written in this one module.
"""

import json
from collections.abc import Iterable, Mapping, Sequence

import chess

from kingsturn.application.ports.json_value import JsonObject
from kingsturn.application.ports.model_client import FunctionDefinition
from kingsturn.application.ports.tools import ServerRefusal, ToolSession
from kingsturn.application.tool_call_outcome import (
    AcceptedMove,
    IllegalMoveAttempt,
    MalformedToolCall,
    NoteWritten,
    ToolCallOutcome,
    ValidToolCall,
)
from kingsturn.domain.board_facts import Attacker, attackers, material, occurrences
from kingsturn.domain.chess_rules import MoveRejected, Termination, game_outcome, read_move
from kingsturn.domain.harness import TurnBudget
from kingsturn.domain.model_json import UnusableJson, read_model_json
from kingsturn.domain.opening_book import OpeningBook
from kingsturn.domain.sides import side_name

MALFORMED = "Malformed tool call: "
MAX_SENT_CHARS = 200
"""How many characters of refused arguments are shown back to the Model."""
NOTE_SHOWN = "It will be shown in your next turn message."


async def run_tool_call(session: ToolSession, name: str, raw_arguments: str) -> ToolCallOutcome:
    """Run one tool call the Model asked for and return its outcome.

    The Model's raw argument text is checked here, once, for every session. A call to a Tool that
    is not offered, with arguments that are not a JSON object, or refused by the server never runs
    and is a Malformed tool call whose text names the problem (CONTEXT.md).

    Raises ``RuntimeError`` when the server refuses arguments that fit the Tool: a fault of
    KingsTurn, which must not count against the Model.
    """
    offered = {function.name: function for function in session.functions}
    if name not in offered:
        return _malformed(f"there is no tool named {name}. Available tools: {', '.join(offered)}.")
    arguments = _json_object(raw_arguments)
    if arguments is None:
        return _malformed("the arguments are not a JSON object.")
    outcome = await session.call(name, arguments)
    if isinstance(outcome, ServerRefusal):
        misfits = _misfits(offered[name], arguments)
        if not misfits:
            raise RuntimeError(
                f"The Tool {name} failed although its arguments fit (the log has the cause): "
                f"{outcome.content}"
            )
        return _malformed(
            f"the arguments do not fit {name}: {'; '.join(misfits)}. You sent {_sent(arguments)}."
        )
    return outcome


def _malformed(reason: str) -> MalformedToolCall:
    return MalformedToolCall(result=f"{MALFORMED}{reason}")


def _misfits(function: FunctionDefinition, arguments: JsonObject) -> list[str]:
    """What is wrong with ``arguments``, in KingsTurn's words.

    The server only decides that a call is refused. Its own text is the MCP library's, which an
    update can change, and then Games before and after differ (research design §38). Every argument
    of a Tool is a string, so a missing one and another type are all that can be wrong.
    """
    properties, required = function.parameters["properties"], function.parameters["required"]
    if not isinstance(properties, Mapping) or not isinstance(required, Sequence):
        raise TypeError(f"The parameters of {function.name} are not a JSON schema of an object")
    missing = [f'"{name}" is missing' for name in required if name not in arguments]
    not_text = [
        f'"{name}" must be a string'
        for name in properties
        if name in arguments and not isinstance(arguments[name], str)
    ]
    return missing + not_text


def _sent(arguments: JsonObject) -> str:
    text = json.dumps(arguments, ensure_ascii=False)
    return text if len(text) <= MAX_SENT_CHARS else f"{text[:MAX_SENT_CHARS]}…"


def _json_object(text: str) -> JsonObject | None:
    try:
        value = read_model_json(text)
    except UnusableJson:
        return None
    return value if isinstance(value, dict) else None


class BoardTurnTools:
    """The ``TurnTools`` of one Turn, computed from its board: the rules of chess, no engine."""

    def __init__(
        self, board: chess.Board, max_note_chars: int = TurnBudget().max_note_chars
    ) -> None:
        self._board = board.copy()
        self._max_note_chars = max_note_chars

    def submit_move(self, move: str) -> ToolCallOutcome:
        """Submit a move in SAN or UCI. A legal move ends the Turn."""
        try:
            chosen = read_move(self._board, move)
        except MoveRejected as rejected:
            return IllegalMoveAttempt(result=f"Illegal move: {rejected.reason}", kind=rejected.kind)
        san = self._board.san(chosen.move)
        return AcceptedMove(
            result=f"Move accepted: {san}.",
            move=chosen.move,
            san=san,
            notation_mismatch=chosen.notation_mismatch,
        )

    def get_board(self) -> ToolCallOutcome:
        """The board as a diagram, White at the bottom, with rank and file labels."""
        files = "  a b c d e f g h"
        rows = [files]
        for rank in range(7, -1, -1):
            pieces = (self._board.piece_at(chess.square(file, rank)) for file in range(8))
            cells = " ".join(piece.symbol() if piece else "." for piece in pieces)
            rows.append(f"{rank + 1} {cells} {rank + 1}")
        rows.append(files)
        rows.append(
            f"{side_name(self._board.turn)} to move. "
            "Uppercase is White, lowercase is Black, . is empty."
        )
        return ValidToolCall("\n".join(rows))

    def get_legal_moves(self, square: str = "") -> ToolCallOutcome:
        """The legal moves in SAN, sorted; only those from ``square`` if one is given."""
        if not square.strip():
            return ValidToolCall(f"Legal moves {_san_list(self._board, self._board.legal_moves)}")
        origin = _parse_square(square)
        if origin is None:
            return _not_a_square(square)
        name = chess.square_name(origin)
        moves = [move for move in self._board.legal_moves if move.from_square == origin]
        if not moves:
            return ValidToolCall(f"No legal moves from {name}.")
        return ValidToolCall(f"Legal moves from {name} {_san_list(self._board, moves)}")

    def get_move_history(self) -> ToolCallOutcome:
        """The moves played so far in this Game, in SAN with move numbers."""
        if not self._board.move_stack:
            return ValidToolCall("No moves have been played yet.")
        history = self._board.root().variation_san(self._board.move_stack)
        # python-chess 2.0 writes "1... e5"; what the Agent reads stays "1...e5" (#284).
        return ValidToolCall(history.replace("... ", "...", 1))

    def get_game_state(self) -> ToolCallOutcome:
        """Side to move, check, castling rights, en passant, repetitions, clock and material.

        A ninth line, the status line ``try_move`` gives, is added only when the Game is over here.
        """
        board = self._board
        en_passant = None
        if board.ep_square is not None and board.has_legal_en_passant():
            en_passant = chess.square_name(board.ep_square)
        ending = _ending(board)
        return ValidToolCall(
            "\n".join(
                [
                    f"Side to move: {side_name(board.turn)}",
                    f"Move number: {board.fullmove_number}",
                    f"In check: {'yes' if board.is_check() else 'no'}",
                    (
                        f"Castling rights: White {_castling(board, chess.WHITE)}; "
                        f"Black {_castling(board, chess.BLACK)}"
                    ),
                    f"En passant square: {en_passant or 'none'}",
                    f"Times this position has occurred: {occurrences(board)}",
                    f"Halfmove clock (50-move rule): {board.halfmove_clock}",
                    (
                        "Material (P=1, N=3, B=3, R=5, Q=9): "
                        f"White {material(board, chess.WHITE)}, "
                        f"Black {material(board, chess.BLACK)}"
                    ),
                    *([ending] if ending is not None else []),
                ]
            )
        )

    def try_move(self, move: str) -> ToolCallOutcome:
        """The position after ``move`` without playing it: FEN, status and the replies."""
        try:
            chosen = read_move(self._board, move)
        except MoveRejected as rejected:
            return ValidToolCall(f"Not a legal move: {rejected.reason}")
        after = self._board.copy()
        san = after.san(chosen.move)
        after.push(chosen.move)
        if after.legal_moves.count() == 0:
            replies = f"{side_name(after.turn)} has no legal replies."
        else:
            replies = (
                f"{side_name(after.turn)}'s legal replies {_san_list(after, after.legal_moves)}"
            )
        return ValidToolCall(
            "\n".join([f"After {san}:", f"FEN: {after.fen()}", _status(after), replies])
        )

    def get_square_info(self, square: str) -> ToolCallOutcome:
        """The pieces of each side that attack ``square``, marking pins and en passant."""
        target = _parse_square(square)
        if target is None:
            return _not_a_square(square)
        board = self._board
        name = chess.square_name(target)
        piece = board.piece_at(target)
        if piece is None:
            return ValidToolCall(
                "\n".join(
                    [
                        f"{name}: empty",
                        f"Controlled by White{_attackers_text(board, chess.WHITE, target)}",
                        f"Controlled by Black{_attackers_text(board, chess.BLACK, target)}",
                    ]
                )
            )
        owner, opponent = piece.color, not piece.color
        return ValidToolCall(
            "\n".join(
                [
                    f"{name}: {side_name(owner)} {chess.piece_name(piece.piece_type)}",
                    f"Attacked by {side_name(opponent)}{_attackers_text(board, opponent, target)}",
                    f"Defended by {side_name(owner)}{_attackers_text(board, owner, target)}",
                ]
            )
        )

    def write_note(self, text: str) -> ToolCallOutcome:
        """Leave a Note for the Agent's next Turn, cut to ``max_note_chars`` if longer."""
        limit = self._max_note_chars
        if len(text) <= limit:
            return NoteWritten(
                result=f"Note saved ({len(text)} characters). {NOTE_SHOWN}",
                note=text,
                truncated=False,
            )
        return NoteWritten(
            result=f"Note saved, but cut to its first {limit} of {len(text)} characters. "
            f"{NOTE_SHOWN}",
            note=text[:limit],
            truncated=True,
        )

    def lookup_opening(self, book: OpeningBook) -> ToolCallOutcome:
        """``book``'s name for this position and its book moves (ADR-0009 exception, ADR-0025)."""
        found = book.lookup(self._board)
        if found is None:
            return ValidToolCall("Not in the opening book.")
        if found.opening is None:
            heading = "In the opening book; no opening is named for this position yet."
        else:
            heading = f"In the opening book: {found.opening.eco} {found.opening.name}."
        if not found.book_moves:
            return ValidToolCall(f"{heading}\nBook moves: none, the book ends here.")
        return ValidToolCall(f"{heading}\nBook moves {_san_list(self._board, found.book_moves)}")


def _castling(board: chess.Board, color: chess.Color) -> str:
    sides = [
        name
        for name, has_right in (
            ("O-O", board.has_kingside_castling_rights(color)),
            ("O-O-O", board.has_queenside_castling_rights(color)),
        )
        if has_right
    ]
    return " and ".join(sides) or "none"


DRAW_REASONS = {
    Termination.STALEMATE: "stalemate",
    Termination.INSUFFICIENT_MATERIAL: "insufficient material",
    Termination.THREEFOLD_REPETITION: "threefold repetition",
    Termination.FIFTY_MOVES: "the fifty-move rule",
}


def _status(board: chess.Board) -> str:
    """How the Game would end in ``board`` (``game_outcome``), else who moves and check."""
    ending = _ending(board)
    if ending is not None:
        return ending
    check = "in check" if board.is_check() else "not in check"
    return f"Status: {side_name(board.turn)} to move, {check}."


def _ending(board: chess.Board) -> str | None:
    """The status line of a Game that is over in ``board``, by the same rule that ends the Game."""
    outcome = game_outcome(board)
    if outcome is None:
        return None
    if outcome.winner is not None:
        return f"Status: checkmate. {side_name(outcome.winner)} wins."
    return f"Status: {DRAW_REASONS[outcome.termination]}. The game is drawn."


def _attackers_text(board: chess.Board, color: chess.Color, target: chess.Square) -> str:
    """`` (count): piece square, ...`` for ``color``'s attackers of ``target``, or ``: none``."""
    pieces = [_attacker_text(attacker) for attacker in attackers(board, color, target)]
    if not pieces:
        return ": none"
    return f" ({len(pieces)}): {', '.join(pieces)}"


def _attacker_text(attacker: Attacker) -> str:
    """``knight e2``, marked ``(pinned to its king)`` or ``(en passant)`` where that applies."""
    mark = " (pinned to its king)" if attacker.pinned else ""
    if attacker.en_passant:
        mark = " (en passant)"
    return f"{chess.piece_name(attacker.piece_type)} {chess.square_name(attacker.square)}{mark}"


def _san_list(board: chess.Board, moves: Iterable[chess.Move]) -> str:
    """``(count): san, san, ...`` with the SANs sorted, so the text never depends on move order."""
    sans = sorted(board.san(move) for move in moves)
    return f"({len(sans)}): {', '.join(sans)}"


def _parse_square(text: str) -> chess.Square | None:
    try:
        return chess.parse_square(text.strip().lower())
    except ValueError:
        return None


def _not_a_square(text: str) -> ValidToolCall:
    return ValidToolCall(f"Not a square: {text}. Give a square such as e2.")
