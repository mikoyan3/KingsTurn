"""The Tools of one Turn, written once as plain functions over the Game state (ADR-0012).

The MCP adapter serves these methods. Each one classifies its own call and returns the Tool call
outcome (CONTEXT.md): the Agent loop records it and never reads state left behind here.
``run_tool_call`` classifies the calls that never reach a Tool as Malformed tool calls.

Besides ``submit_move``, the Observe Tools (``get_board``, ``get_legal_moves``,
``get_move_history``, ``get_game_state``) and Calculate Tools (``try_move``, ``get_square_info``)
are valid calls that change nothing about the Turn. Their output follows the giveaway rule
(ADR-0009): it is computed from the rules of chess and the current Game only, never by an engine.
Their exact text is part of the Tool set version (docs/thesis/experiments.md).
"""

import json
from collections.abc import Iterable

import chess

from kingsturn.application.ports.json_value import JsonObject
from kingsturn.application.ports.tools import ServerRefusal, ToolSession
from kingsturn.application.tool_call_outcome import (
    AcceptedMove,
    IllegalMoveAttempt,
    MalformedToolCall,
    NoteWritten,
    ToolCallOutcome,
    ValidToolCall,
)
from kingsturn.domain.chess_rules import MoveRejected, Termination, game_outcome, read_move
from kingsturn.domain.harness import TurnBudget
from kingsturn.domain.opening_book import lichess_opening_book

MALFORMED = "Malformed tool call: "
NOTE_SHOWN = "It will be shown in your next turn message."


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


def _json_object(text: str) -> JsonObject | None:
    try:
        value = json.loads(text)
    except json.JSONDecodeError:
        return None
    return value if isinstance(value, dict) else None


class TurnTools:
    """Tool functions bound to the position of one Turn."""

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
            f"{_side(self._board.turn)} to move. "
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
        return ValidToolCall(self._board.root().variation_san(self._board.move_stack))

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
                    f"Side to move: {_side(board.turn)}",
                    f"Move number: {board.fullmove_number}",
                    f"In check: {'yes' if board.is_check() else 'no'}",
                    f"Castling rights: White {_castling(board, chess.WHITE)}; "
                    f"Black {_castling(board, chess.BLACK)}",
                    f"En passant square: {en_passant or 'none'}",
                    f"Times this position has occurred: {_occurrences(board)}",
                    f"Halfmove clock (50-move rule): {board.halfmove_clock}",
                    "Material (P=1, N=3, B=3, R=5, Q=9): "
                    f"White {_material(board, chess.WHITE)}, Black {_material(board, chess.BLACK)}",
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
            replies = f"{_side(after.turn)} has no legal replies."
        else:
            replies = f"{_side(after.turn)}'s legal replies {_san_list(after, after.legal_moves)}"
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
                        f"Controlled by White{_attackers(board, chess.WHITE, target)}",
                        f"Controlled by Black{_attackers(board, chess.BLACK, target)}",
                    ]
                )
            )
        owner, opponent = piece.color, not piece.color
        return ValidToolCall(
            "\n".join(
                [
                    f"{name}: {_side(owner)} {chess.piece_name(piece.piece_type)}",
                    f"Attacked by {_side(opponent)}{_attackers(board, opponent, target)}",
                    f"Defended by {_side(owner)}{_attackers(board, owner, target)}",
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

    def lookup_opening(self) -> ToolCallOutcome:
        """The opening book's name for this position and its book moves (ADR-0009 exception)."""
        found = lichess_opening_book().lookup(self._board)
        if found is None:
            return ValidToolCall("Not in the opening book.")
        if found.opening is None:
            heading = "In the opening book; no opening is named for this position yet."
        else:
            heading = f"In the opening book: {found.opening.eco} {found.opening.name}."
        if not found.book_moves:
            return ValidToolCall(f"{heading}\nBook moves: none, the book ends here.")
        return ValidToolCall(f"{heading}\nBook moves {_san_list(self._board, found.book_moves)}")


def _side(color: chess.Color) -> str:
    return "White" if color == chess.WHITE else "Black"


PIECE_VALUES = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9}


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


def _occurrences(board: chess.Board) -> int:
    """How often the current position has occurred in this Game, counting it now.

    Positions are compared by their EPD (placement, side to move, castling rights and a legal en
    passant square), the same things the repetition rule compares.
    """
    current = board.epd()
    earlier = board.copy()
    count = 1
    while earlier.move_stack:
        earlier.pop()
        count += earlier.epd() == current
    return count


def _material(board: chess.Board, color: chess.Color) -> int:
    return sum(
        value * len(board.pieces(piece_type, color)) for piece_type, value in PIECE_VALUES.items()
    )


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
    return f"Status: {_side(board.turn)} to move, {check}."


def _ending(board: chess.Board) -> str | None:
    """The status line of a Game that is over in ``board``, by the same rule that ends the Game."""
    outcome = game_outcome(board)
    if outcome is None:
        return None
    if outcome.winner is not None:
        return f"Status: checkmate. {_side(outcome.winner)} wins."
    return f"Status: {DRAW_REASONS[outcome.termination]}. The game is drawn."


def _attackers(board: chess.Board, color: chess.Color, target: chess.Square) -> str:
    """`` (count): piece square, ...`` for ``color``'s pieces attacking ``target``, or ``: none``.

    A piece pinned to its own king is still listed, marked as pinned. A pawn that can legally take
    the pawn on ``target`` en passant is listed too, marked as such, although it does not attack
    the square itself.
    """
    placement = board.piece_map()
    pieces = []
    for origin in board.attackers(color, target):
        piece_type = placement[origin].piece_type
        pin = " (pinned to its king)" if board.is_pinned(color, origin) else ""
        pieces.append(f"{chess.piece_name(piece_type)} {chess.square_name(origin)}{pin}")
    if color == board.turn:
        for move in board.legal_moves:
            if board.is_en_passant(move) and _en_passant_victim(board) == target:
                pieces.append(f"pawn {chess.square_name(move.from_square)} (en passant)")
    if not pieces:
        return ": none"
    return f" ({len(pieces)}): {', '.join(pieces)}"


def _en_passant_victim(board: chess.Board) -> chess.Square | None:
    """The square of the pawn that just moved two squares, if it can be taken en passant."""
    if board.ep_square is None:
        return None
    return board.ep_square - 8 if board.turn == chess.WHITE else board.ep_square + 8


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
