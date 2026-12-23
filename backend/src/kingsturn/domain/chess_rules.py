"""Chess rules as KingsTurn applies them, on top of python-chess (ADR-0002).

- ``read_move``: what a ``submit_move`` means. SAN or UCI is accepted; anything else is an Illegal
  move attempt with a reason the Agent is told. Each reason is its own code path (no piece on the
  origin square, no piece that can make the move, a blocked pawn or slider, the king left in check,
  ambiguous, unreadable) and carries the Illegal move kind stored with it (#79); a text naming a
  move already played in the Game is kind ``ALREADY_PLAYED`` first.
- ``game_outcome``: the normal chess endings. Draws by threefold repetition and the fifty-move rule
  are applied as soon as they can be claimed, because Agents have no way to claim them.
- ``forfeit_outcome``: a forfeited Turn loses the Game (ADR-0010).
- ``replay``: rebuild a position from the recorded Moves.

One module although long: it is the one place that puts python-chess's rules into KingsTurn's words
(a move, an ending, a PGN), and the reasons a Model is told for a rejected move are read together.
"""

from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from enum import StrEnum

import chess
import chess.pgn

from kingsturn.domain.sides import color_name


class Termination(StrEnum):
    """How a Game ended."""

    CHECKMATE = "checkmate"
    STALEMATE = "stalemate"
    INSUFFICIENT_MATERIAL = "insufficient_material"
    THREEFOLD_REPETITION = "threefold_repetition"
    FIFTY_MOVES = "fifty_moves"
    FORFEIT = "forfeit"


class GameResult(StrEnum):
    """A Game's result, in PGN notation."""

    WHITE_WON = "1-0"
    BLACK_WON = "0-1"
    DRAW = "1/2-1/2"
    NONE = "*"
    """No result: the Game was aborted."""


@dataclass(frozen=True)
class GameOutcome:
    """The result of a Game, why it ended, and the winner if any."""

    result: GameResult
    termination: Termination
    winner: chess.Color | None


class IllegalMoveKind(StrEnum):
    """Why a move was rejected: the Illegal move kind stored with every Illegal move attempt."""

    ALREADY_PLAYED = "already_played"
    NO_OWN_PIECE = "no_own_piece"
    PIECE_CANNOT_MOVE_THERE = "piece_cannot_move_there"
    PATH_BLOCKED = "path_blocked"
    LEAVES_KING_IN_CHECK = "leaves_king_in_check"
    AMBIGUOUS = "ambiguous"
    UNREADABLE = "unreadable"


@dataclass(frozen=True)
class ReadMove:
    """A legal move read from a submitted text, and whether the text's SAN signs contradict it."""

    move: chess.Move
    notation_mismatch: bool


class MoveRejected(Exception):
    """An Illegal move attempt: not a legal move here.

    ``reason`` is what the Agent is told; ``kind`` is the Illegal move kind that is stored.
    """

    def __init__(self, reason: str, kind: IllegalMoveKind) -> None:
        super().__init__(reason)
        self.reason = reason
        self.kind = kind


_READ_HELP = "cannot be read as a move in SAN (e.g. Nf3) or UCI (e.g. g1f3)."

_SAN_PIECES = {
    "K": chess.KING,
    "Q": chess.QUEEN,
    "R": chess.ROOK,
    "B": chess.BISHOP,
    "N": chess.KNIGHT,
}

_SQUARE_NAME_CHARS = len("d8")

# python-chess numbers the squares rank by rank, so one rank is this far.
_SQUARES_PER_RANK = 8


def _san_target(candidate: str) -> str | None:
    """The destination square a SAN move names (``"d8"`` in ``"Qxd8+"``), if it names one."""
    body = candidate.rstrip("+#!?")
    # Something stands before the square: a bare one is a pawn push (``_san_pawn_push``).
    if len(body) > _SQUARE_NAME_CHARS and body[-2] in "abcdefgh" and body[-1] in "12345678":
        return body[-_SQUARE_NAME_CHARS:]
    return None


_TERMINATIONS = {
    chess.Termination.CHECKMATE: Termination.CHECKMATE,
    chess.Termination.STALEMATE: Termination.STALEMATE,
    chess.Termination.INSUFFICIENT_MATERIAL: Termination.INSUFFICIENT_MATERIAL,
    chess.Termination.THREEFOLD_REPETITION: Termination.THREEFOLD_REPETITION,
    chess.Termination.FIVEFOLD_REPETITION: Termination.THREEFOLD_REPETITION,
    chess.Termination.FIFTY_MOVES: Termination.FIFTY_MOVES,
    chess.Termination.SEVENTYFIVE_MOVES: Termination.FIFTY_MOVES,
}


def read_move(board: chess.Board, text: str) -> ReadMove:
    """The legal move ``text`` names in ``board`` (SAN or UCI); raises ``MoveRejected`` otherwise.

    Never changes ``board``. A rejected text that names a move already played in this Game (found
    in ``board.move_stack``) is kind ``ALREADY_PLAYED`` whatever else is wrong with it, and the
    reason says on which move it was played.
    """
    candidate = text.strip()
    try:
        move = _read_legal_move(board, candidate)
        return ReadMove(move, _signs_contradict(board, move, candidate))
    except MoveRejected as rejected:
        move_number = _already_played_on(board, candidate)
        if move_number is None:
            raise
        raise MoveRejected(
            f"{rejected.reason} {candidate} was already played on move {move_number}.",
            IllegalMoveKind.ALREADY_PLAYED,
        ) from None


def _signs_contradict(board: chess.Board, move: chess.Move, text: str) -> bool:
    """Whether a SAN sign in ``text`` (``x``, ``+``, ``#``) is wrong for ``move`` (ADR-0020).

    An omitted sign is never wrong. UCI has no signs, so it never contradicts. ``+`` on a mating
    move is right (mate is check).
    """
    has_capture, has_check, has_mate = "x" in text, "+" in text, "#" in text
    if not (has_capture or has_check or has_mate):
        return False
    gives_check = board.gives_check(move)
    after = board.copy(stack=False)
    after.push(move)
    return (
        (has_capture and not board.is_capture(move))
        or (has_check and not gives_check)
        or (has_mate and not after.is_checkmate())
    )


def _san_key(text: str) -> str:
    """SAN without check, capture and promotion signs, castling with letters. Case matters."""
    return text.strip().rstrip("+#!?").replace("x", "").replace("=", "").replace("0", "O")


def _already_played_on(board: chess.Board, candidate: str) -> int | None:
    """The move number of the latest move in ``board``'s history that ``candidate`` names."""
    if not candidate:
        return None
    key = _san_key(candidate)
    replayed = board.root()
    found: int | None = None
    for move in board.move_stack:
        if _san_key(replayed.san(move)) == key or move.uci() == candidate.lower():
            found = replayed.fullmove_number
        replayed.push(move)
    return found


def _read_legal_move(board: chess.Board, candidate: str) -> chess.Move:
    if not candidate:
        raise MoveRejected("No move was given.", IllegalMoveKind.UNREADABLE)
    move = _parse_uci(board, candidate) or _parse_san(board, candidate)
    if move not in board.legal_moves:  # the null move ("0000", "--") parses but is never legal
        raise MoveRejected(
            f"{candidate} is not a legal move in this position.",
            IllegalMoveKind.PIECE_CANNOT_MOVE_THERE,
        )
    return move


def _parse_uci(board: chess.Board, candidate: str) -> chess.Move | None:
    """The move ``candidate`` names in UCI, or ``None`` if it is not written as UCI."""
    try:
        move = chess.Move.from_uci(candidate.lower())
    except chess.InvalidMoveError:
        return None
    try:
        # parse_uci also maps king-takes-rook castling (e1h1) to the standard form.
        return board.parse_uci(move.uci())
    except chess.IllegalMoveError:
        raise _uci_rejection(board, move, candidate) from None


def _uci_rejection(board: chess.Board, move: chess.Move, candidate: str) -> MoveRejected:
    """Why the UCI ``move`` is not legal.

    The first reason that holds is the one told, so the checks stay together, in this order.
    """
    if board.is_pseudo_legal(move):
        return MoveRejected(
            f"{candidate} is not a legal move: it would leave your king in check.",
            IllegalMoveKind.LEAVES_KING_IN_CHECK,
        )
    piece = board.piece_at(move.from_square)
    if piece is None or piece.color != board.turn:
        origin = chess.square_name(move.from_square)
        return MoveRejected(
            f"{candidate} is not a legal move: you have no piece on {origin}.",
            IllegalMoveKind.NO_OWN_PIECE,
        )
    if move.promotion is None and board.is_legal(
        chess.Move(move.from_square, move.to_square, chess.QUEEN)
    ):
        example = f"{candidate}q"
        return MoveRejected(
            f"{candidate} is not a legal move: a pawn reaching the last rank must name its "
            f"promotion piece (e.g. {example}).",
            IllegalMoveKind.PIECE_CANNOT_MOVE_THERE,
        )
    if piece.piece_type == chess.PAWN and chess.square_file(move.from_square) == chess.square_file(
        move.to_square
    ):
        blocker = _first_occupied(board, move.from_square, move.to_square)
        if blocker is not None:
            return _blocked(board, candidate, move.from_square, blocker)
    slide_blocker = _slide_blocker(board, move.from_square, move.to_square)
    if slide_blocker is not None:
        return _blocked(board, candidate, move.from_square, slide_blocker)
    occupant = board.piece_at(move.to_square)
    if occupant is not None and occupant.color == board.turn:
        return MoveRejected(
            f"{candidate} is not a legal move: {chess.square_name(move.to_square)} is "
            f"occupied by your own {chess.piece_name(occupant.piece_type)}.",
            IllegalMoveKind.PIECE_CANNOT_MOVE_THERE,
        )
    return MoveRejected(
        f"{candidate} is not a legal move: your {chess.piece_name(piece.piece_type)} on "
        f"{chess.square_name(move.from_square)} cannot move to "
        f"{chess.square_name(move.to_square)}.",
        IllegalMoveKind.PIECE_CANNOT_MOVE_THERE,
    )


# The example given when the ambiguous text names no piece or square to build one from.
_ANY_DISAMBIGUATION_EXAMPLE = "Nhg3"


def _disambiguation_example(board: chess.Board, candidate: str) -> str:
    """``"Rae1"`` for an ambiguous ``Re1``: the SAN with the origin file of one candidate piece."""
    piece_type = _SAN_PIECES.get(candidate[0])
    target = _san_target(candidate)
    if piece_type is None or target is None:
        return _ANY_DISAMBIGUATION_EXAMPLE
    square = chess.parse_square(target)
    origins = sorted(
        move.from_square
        for move in board.legal_moves
        if move.to_square == square and board.piece_type_at(move.from_square) == piece_type
    )
    origin, others = origins[0], origins[1:]
    name = chess.square_name(origin)
    if all(chess.square_file(o) != chess.square_file(origin) for o in others):
        origin_hint = name[0]
    elif all(chess.square_rank(o) != chess.square_rank(origin) for o in others):
        origin_hint = name[1]
    else:
        origin_hint = name
    return f"{candidate[0]}{origin_hint}{target}"


def _pseudo_legal_by(board: chess.Board, piece_type: chess.PieceType, target: str) -> bool:
    """Whether a ``piece_type`` piece could reach ``target`` but for the king's safety."""
    square = chess.parse_square(target)
    return any(
        move.to_square == square
        and board.piece_type_at(move.from_square) == piece_type
        and not board.is_legal(move)
        for move in board.pseudo_legal_moves
    )


def _slide_blocker(board: chess.Board, origin: chess.Square, target: chess.Square) -> int | None:
    """The piece standing between a rook, bishop or queen on ``origin`` and ``target``, if any."""
    piece = board.piece_at(origin)
    if piece is None or piece.piece_type not in (chess.ROOK, chess.BISHOP, chess.QUEEN):
        return None
    on_empty_board = chess.Board(None)
    on_empty_board.set_piece_at(origin, piece)
    if target not in on_empty_board.attacks(origin):
        return None
    between = sorted(
        chess.SquareSet(chess.between(origin, target)),
        key=lambda sq: chess.square_distance(origin, sq),
    )
    return next((sq for sq in between if board.piece_at(sq) is not None), None)


def _san_pawn_push(board: chess.Board, candidate: str) -> tuple[chess.Square, chess.Square] | None:
    """The pawn a SAN push like ``a5`` means and the piece that blocks it, if one does."""
    target_name = candidate.rstrip("+#!?")
    if len(target_name) != _SQUARE_NAME_CHARS:
        return None
    target = chess.parse_square(target_name)
    step = -_SQUARES_PER_RANK if board.turn == chess.WHITE else _SQUARES_PER_RANK
    for origin in (target + step, target + 2 * step):
        if origin in chess.SQUARES and board.piece_at(origin) == chess.Piece(
            chess.PAWN, board.turn
        ):
            blocker = _first_occupied(board, origin, target)
            return (origin, blocker) if blocker is not None else None
    return None


def _first_occupied(board: chess.Board, origin: chess.Square, target: chess.Square) -> int | None:
    """The first occupied square after ``origin``, up to and including ``target``."""
    for square in [*chess.SquareSet(chess.between(origin, target)), target]:
        if board.piece_at(square) is not None:
            return int(square)
    return None


def _blocked(
    board: chess.Board, candidate: str, origin: chess.Square, blocker: chess.Square
) -> MoveRejected:
    """The rejection for a pawn or slider on ``origin`` whose way is blocked on ``blocker``."""
    piece_type = board.piece_type_at(origin)
    name = chess.piece_name(piece_type) if piece_type is not None else "piece"
    return MoveRejected(
        f"{candidate} is not a legal move: your {name} on "
        f"{chess.square_name(origin)} is blocked by the {_describe(board, blocker)} on "
        f"{chess.square_name(blocker)}.",
        IllegalMoveKind.PATH_BLOCKED,
    )


def _describe(board: chess.Board, square: chess.Square) -> str:
    """``"white pawn"`` for the piece on ``square``."""
    piece = board.piece_at(square)
    if piece is None:
        return "empty square"
    return f"{color_name(piece.color)} {chess.piece_name(piece.piece_type)}"


def _parse_san(board: chess.Board, candidate: str) -> chess.Move:
    try:
        return board.parse_san(candidate)
    except chess.AmbiguousMoveError:
        raise MoveRejected(
            f"{candidate} is ambiguous: more than one piece can make it. "
            f"Add the origin file or rank (e.g. {_disambiguation_example(board, candidate)}).",
            IllegalMoveKind.AMBIGUOUS,
        ) from None
    except chess.IllegalMoveError:
        raise _san_rejection(board, candidate) from None
    except chess.InvalidMoveError:
        raise MoveRejected(f"{candidate} {_READ_HELP}", IllegalMoveKind.UNREADABLE) from None


def _san_rejection(board: chess.Board, candidate: str) -> MoveRejected:
    """Why the SAN move ``candidate`` is not legal.

    The first reason that holds is the one told, so the checks stay together, in this order.
    """
    piece_type = _SAN_PIECES.get(candidate[0])
    target = _san_target(candidate)
    if piece_type is not None and target is not None and not board.pieces(piece_type, board.turn):
        name = chess.piece_name(piece_type)
        return MoveRejected(
            f"{candidate} is not a legal move: none of your pieces can move to {target} "
            f"as named (you have no {name}).",
            IllegalMoveKind.NO_OWN_PIECE,
        )
    if target is not None and _pseudo_legal_by(board, piece_type or chess.PAWN, target):
        return MoveRejected(
            f"{candidate} is not a legal move: it would leave your king in check.",
            IllegalMoveKind.LEAVES_KING_IN_CHECK,
        )
    if piece_type in (chess.ROOK, chess.BISHOP, chess.QUEEN) and target is not None:
        for origin in board.pieces(piece_type, board.turn):
            slide_blocker = _slide_blocker(board, origin, chess.parse_square(target))
            if slide_blocker is not None:
                return _blocked(board, candidate, origin, slide_blocker)
    pawn_push = _san_pawn_push(board, candidate)
    if pawn_push is not None:
        origin, blocker = pawn_push
        return _blocked(board, candidate, origin, blocker)
    return MoveRejected(
        f"{candidate} is not a legal move in this position.",
        IllegalMoveKind.PIECE_CANNOT_MOVE_THERE,
    )


def game_outcome(board: chess.Board) -> GameOutcome | None:
    """How the Game in ``board`` has ended, or ``None`` while it goes on."""
    outcome = board.outcome(claim_draw=True)
    if outcome is None:
        return None
    return GameOutcome(
        GameResult(outcome.result()), _TERMINATIONS[outcome.termination], outcome.winner
    )


def forfeit_outcome(forfeiting: chess.Color) -> GameOutcome:
    """The Game lost by the side whose Turn was forfeited."""
    winner = not forfeiting
    result = GameResult.WHITE_WON if winner == chess.WHITE else GameResult.BLACK_WON
    return GameOutcome(result, Termination.FORFEIT, winner)


def replay(start_fen: str, moves_uci: Iterable[str]) -> chess.Board:
    """The position after playing the recorded Moves (UCI) from ``start_fen``."""
    board = chess.Board(start_fen)
    for uci in moves_uci:
        board.push_uci(uci)
    return board


def game_pgn(
    start_fen: str, moves_uci: Iterable[str], result: GameResult, headers: dict[str, str]
) -> str:
    """The Game as PGN. A non-standard start position is written with SetUp/FEN headers."""
    return str(pgn_record(start_fen, moves_uci, {**headers, "Result": str(result)}))


def pgn_record(
    start_fen: str, moves_uci: Iterable[str], headers: Mapping[str, str]
) -> chess.pgn.Game:
    """The Game as a PGN record with ``headers``, each written so that any PGN reader can read it.

    A PGN header is one line in double quotes, and python-chess writes a player's name as it is
    (#190). So any run of whitespace, line breaks included, becomes one space, and a double quote a
    single one.
    """
    record = chess.pgn.Game.from_board(replay(start_fen, moves_uci))
    for name, value in headers.items():
        record.headers[name] = " ".join(value.split()).replace('"', "'")
    return record
