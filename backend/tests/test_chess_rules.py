"""The chess rules seam: reading a submitted move, Game endings and replay (domain, no I/O).

Example tests pin the reasons an Agent is told; property tests (hypothesis) check the rules on
random legal positions; golden PGNs pin every kind of ending and the special moves.

One file although long: it is the whole seam of ``domain.chess_rules``, and most of it is the list
of rejected inputs with the reason and kind each one gets, which are read against each other.
"""

from pathlib import Path

import chess
import chess.pgn
import pytest
from hypothesis import given
from hypothesis import strategies as st

from game_seats import START
from kingsturn.domain.chess_rules import (
    GameOutcome,
    GameResult,
    MoveRejected,
    Termination,
    forfeit_outcome,
    game_outcome,
    read_move,
    replay,
)
from known_games import position

PGN_FIXTURES = Path(__file__).parent / "fixtures" / "pgn"


@st.composite
def legal_positions(draw: st.DrawFn) -> chess.Board:
    """A position reached by up to 80 random legal moves from the start, stopping at an ending."""
    board = chess.Board()
    for choice in draw(st.lists(st.integers(min_value=0), max_size=80)):
        moves = list(board.legal_moves)
        if not moves or board.outcome(claim_draw=True) is not None:
            break
        board.push(moves[choice % len(moves)])
    return board


# --- reading a submitted move -------------------------------------------------------------------


@pytest.mark.parametrize("text", ["e4", "e2e4", " e4 ", "e2e4\n", "E2E4"])
def test_a_move_is_read_from_san_or_uci(text: str) -> None:
    assert read_move(chess.Board(), text).move == chess.Move.from_uci("e2e4")


def test_san_check_and_mate_marks_are_accepted() -> None:
    board = position(START, "f3", "e5", "g4")

    assert read_move(board, "Qh4#").move == chess.Move.from_uci("d8h4")
    assert read_move(board, "Qh4+").move == chess.Move.from_uci("d8h4")


def test_castling_is_read_in_every_common_spelling() -> None:
    board = chess.Board("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1")

    for text in ["O-O", "0-0", "e1g1"]:
        assert read_move(board, text).move == chess.Move.from_uci("e1g1")


@pytest.mark.parametrize(
    ("text", "reason"),
    [
        ("", "No move was given."),
        ("   ", "No move was given."),
        ("e5", "e5 is not a legal move in this position."),
        ("e2e5", "e2e5 is not a legal move: your pawn on e2 cannot move to e5."),
        ("Ke2", "Ke2 is not a legal move in this position."),
        ("castle", "castle cannot be read as a move in SAN (e.g. Nf3) or UCI (e.g. g1f3)."),
        ("0000", "0000 is not a legal move in this position."),
        ("--", "-- is not a legal move in this position."),
    ],
)
def test_unreadable_or_illegal_moves_are_rejected_with_a_reason(text: str, reason: str) -> None:
    with pytest.raises(MoveRejected) as raised:
        read_move(chess.Board(), text)

    assert raised.value.reason == reason


def test_an_ambiguous_san_move_asks_for_the_origin() -> None:
    board = chess.Board("4k3/8/8/8/8/8/8/4KN1N w - - 0 1")  # knights on f1 and h1 both reach g3

    with pytest.raises(MoveRejected) as raised:
        read_move(board, "Ng3")

    assert raised.value.reason == (
        "Ng3 is ambiguous: more than one piece can make it. "
        "Add the origin file or rank (e.g. Nfg3)."
    )


def test_a_move_that_leaves_the_king_in_check_says_so() -> None:
    board = chess.Board("4k3/8/8/8/8/8/4r3/4K2R w K - 0 1")  # the e2 rook gives check

    with pytest.raises(MoveRejected) as raised:
        read_move(board, "h1h8")

    assert raised.value.reason == "h1h8 is not a legal move: it would leave your king in check."


def test_a_uci_move_from_an_empty_square_says_you_have_no_piece_there() -> None:
    board = chess.Board("4k3/8/p7/8/8/8/8/4K3 b - - 0 1")  # the black pawn already stands on a6

    with pytest.raises(MoveRejected) as raised:
        read_move(board, "a7a6")

    assert raised.value.reason == "a7a6 is not a legal move: you have no piece on a7."


def test_a_san_move_by_a_piece_you_no_longer_have_says_none_can_make_it() -> None:
    board = chess.Board("3rk3/8/8/8/8/8/8/4K3 w - - 0 1")  # the queens were traded

    with pytest.raises(MoveRejected) as raised:
        read_move(board, "Qxd8+")

    assert raised.value.reason == (
        "Qxd8+ is not a legal move: none of your pieces can move to d8 as named "
        "(you have no queen)."
    )


@pytest.mark.parametrize(
    ("text", "reason"),
    [
        (
            "a6a5",
            "a6a5 is not a legal move: your pawn on a6 is blocked by the white pawn on a5.",
        ),
        (
            "a5",
            "a5 is not a legal move: your pawn on a6 is blocked by the white pawn on a5.",
        ),
    ],
)
def test_a_pawn_move_onto_an_occupied_square_says_the_pawn_is_blocked(
    text: str, reason: str
) -> None:
    board = chess.Board("4k3/8/p7/P7/8/8/8/4K3 b - - 0 1")  # a white pawn stands on a5

    with pytest.raises(MoveRejected) as raised:
        read_move(board, text)

    assert raised.value.reason == reason


@pytest.mark.parametrize(
    ("text", "reason"),
    [
        (
            "a1a4",
            "a1a4 is not a legal move: your rook on a1 is blocked by the white pawn on a2.",
        ),
        (
            "Ra4",
            "Ra4 is not a legal move: your rook on a1 is blocked by the white pawn on a2.",
        ),
    ],
)
def test_a_slide_through_a_piece_says_the_path_is_blocked(text: str, reason: str) -> None:
    board = chess.Board("4k3/8/8/8/8/8/P7/R3K3 w - - 0 1")  # the a2 pawn stands in the rook's way

    with pytest.raises(MoveRejected) as raised:
        read_move(board, text)

    assert raised.value.reason == reason


@pytest.mark.parametrize(
    ("text", "reason"),
    [
        ("Kf7", "Kf7 is not a legal move: it would leave your king in check."),
        ("g6f7", "g6f7 is not a legal move: it would leave your king in check."),
    ],
)
def test_a_king_move_onto_an_attacked_square_says_it_leaves_the_king_in_check(
    text: str, reason: str
) -> None:
    board = chess.Board("7k/r7/6K1/8/8/8/8/8 w - - 0 1")  # the a7 rook controls the whole 7th rank

    with pytest.raises(MoveRejected) as raised:
        read_move(board, text)

    assert raised.value.reason == reason


def test_an_ambiguous_rook_move_asks_for_the_origin_with_an_example() -> None:
    board = chess.Board("4k3/8/8/8/8/8/K7/R5R1 w - - 0 1")  # rooks on a1 and g1 both reach e1

    with pytest.raises(MoveRejected) as raised:
        read_move(board, "Re1")

    assert raised.value.reason == (
        "Re1 is ambiguous: more than one piece can make it. "
        "Add the origin file or rank (e.g. Rae1)."
    )


def test_unreadable_text_says_it_is_neither_san_nor_uci() -> None:
    with pytest.raises(MoveRejected) as raised:
        read_move(chess.Board(), "xyz")

    assert raised.value.reason == (
        "xyz cannot be read as a move in SAN (e.g. Nf3) or UCI (e.g. g1f3)."
    )


@pytest.mark.parametrize(
    ("text", "reason"),
    [
        ("b1d3", "b1d3 is not a legal move: your knight on b1 cannot move to d3."),
        ("d1d2", "d1d2 is not a legal move: d2 is occupied by your own pawn."),
    ],
)
def test_a_uci_move_the_piece_cannot_make_says_it_cannot_move_there(text: str, reason: str) -> None:
    with pytest.raises(MoveRejected) as raised:
        read_move(chess.Board(), text)

    assert raised.value.reason == reason


@pytest.mark.parametrize(
    ("fen", "text", "reason"),
    [
        (
            "8/4P3/8/8/8/8/7k/K7 w - - 0 1",  # a pawn on e7, no promotion piece named
            "e8",
            "e8 is not a legal move in this position.",
        ),
        (
            "4k3/8/8/3p4/4P3/8/2P5/4K3 w - - 0 1",  # only the e4 pawn can capture on d5
            "cxd5",
            "cxd5 is not a legal move in this position.",
        ),
    ],
)
def test_a_rejected_move_that_is_not_about_check_does_not_blame_the_king(
    fen: str, text: str, reason: str
) -> None:
    with pytest.raises(MoveRejected) as raised:
        read_move(chess.Board(fen), text)

    assert raised.value.reason == reason


def test_a_uci_promotion_without_a_piece_asks_for_the_promotion_piece() -> None:
    board = chess.Board("8/4P3/8/8/8/8/7k/K7 w - - 0 1")  # the e7 pawn can promote on e8

    with pytest.raises(MoveRejected) as raised:
        read_move(board, "e7e8")

    assert raised.value.reason == (
        "e7e8 is not a legal move: a pawn reaching the last rank must name its promotion piece "
        "(e.g. e7e8q)."
    )


# --- the Illegal move kind of a rejection -------------------------------------------------------
@pytest.mark.parametrize("text", ["", "   ", "xyz", "castle"])
def test_text_that_is_no_move_is_kind_unreadable(text: str) -> None:
    with pytest.raises(MoveRejected) as raised:
        read_move(chess.Board(), text)

    assert raised.value.kind == "unreadable"


def test_a_move_two_pieces_can_make_is_kind_ambiguous() -> None:
    board = chess.Board("4k3/8/8/8/8/8/K7/R5R1 w - - 0 1")  # rooks on a1 and g1 both reach e1

    with pytest.raises(MoveRejected) as raised:
        read_move(board, "Re1")

    assert raised.value.kind == "ambiguous"


@pytest.mark.parametrize(
    ("fen", "text"),
    [
        ("4k3/8/8/8/8/8/4r3/4K2R w K - 0 1", "h1h8"),  # the e2 rook gives check; UCI
        ("4k3/8/8/8/8/8/4r3/4K2R w K - 0 1", "Rh8"),  # the same, in SAN
        ("7k/r7/6K1/8/8/8/8/8 w - - 0 1", "Kf7"),  # the king steps onto the a7 rook's rank
        ("7k/r7/6K1/8/8/8/8/8 w - - 0 1", "g6f7"),
    ],
)
def test_a_move_that_leaves_the_king_in_check_is_kind_leaves_king_in_check(
    fen: str, text: str
) -> None:
    with pytest.raises(MoveRejected) as raised:
        read_move(chess.Board(fen), text)

    assert raised.value.kind == "leaves_king_in_check"


@pytest.mark.parametrize(
    ("fen", "text"),
    [
        ("4k3/8/p7/P7/8/8/8/4K3 b - - 0 1", "a6a5"),  # pawn blocked by the a5 pawn; UCI
        ("4k3/8/p7/P7/8/8/8/4K3 b - - 0 1", "a5"),  # SAN
        ("4k3/8/8/8/8/8/P7/R3K3 w - - 0 1", "a1a4"),  # rook behind its own a2 pawn; UCI
        ("4k3/8/8/8/8/8/P7/R3K3 w - - 0 1", "Ra4"),  # SAN
    ],
)
def test_a_blocked_pawn_or_slider_is_kind_path_blocked(fen: str, text: str) -> None:
    with pytest.raises(MoveRejected) as raised:
        read_move(chess.Board(fen), text)

    assert raised.value.kind == "path_blocked"


@pytest.mark.parametrize(
    ("fen", "text"),
    [
        ("4k3/8/p7/8/8/8/8/4K3 b - - 0 1", "a7a6"),  # nothing on a7 (the pawn stands on a6)
        ("3rk3/8/8/8/8/8/8/4K3 w - - 0 1", "Qxd8+"),  # white has no queen
    ],
)
def test_a_move_by_a_piece_you_do_not_have_is_kind_no_own_piece(fen: str, text: str) -> None:
    with pytest.raises(MoveRejected) as raised:
        read_move(chess.Board(fen), text)

    assert raised.value.kind == "no_own_piece"


@pytest.mark.parametrize(
    ("fen", "text"),
    [
        ("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "b1d3"),  # not a knight move
        ("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "d1d2"),  # own pawn on d2
        ("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "e5"),  # no pawn reaches e5
        ("8/4P3/8/8/8/8/7k/K7 w - - 0 1", "e7e8"),  # promotion piece not named
        ("4k3/8/8/3p4/4P3/8/2P5/4K3 w - - 0 1", "cxd5"),  # the c2 pawn cannot capture on d5
    ],
)
def test_a_move_the_piece_cannot_make_is_kind_piece_cannot_move_there(fen: str, text: str) -> None:
    with pytest.raises(MoveRejected) as raised:
        read_move(chess.Board(fen), text)

    assert raised.value.kind == "piece_cannot_move_there"


def _queens_traded_on_d8() -> chess.Board:
    """White to move after Qxd8+ Kxd8 Ke2 Ke7: the queens went off on d8 and white has none."""
    return position("3qk3/8/8/8/8/8/8/3QK3 w - - 0 1", "Qxd8+", "Kxd8", "Ke2", "Ke7")


@pytest.mark.parametrize("text", ["Qxd8+", "Qxd8", "d1d8"])
def test_naming_a_move_already_played_is_kind_already_played_before_any_other_kind(
    text: str,
) -> None:
    with pytest.raises(MoveRejected) as raised:
        read_move(_queens_traded_on_d8(), text)  # without the history this is kind no_own_piece

    assert raised.value.kind == "already_played"


@pytest.mark.parametrize("text", ["a5", "a7a5"])
def test_resubmitting_your_own_previous_move_is_kind_already_played(text: str) -> None:
    board = chess.Board("4k3/p7/8/8/8/8/8/4K3 b - - 0 1")
    for uci in ["a7a5", "e1e2"]:
        board.push_uci(uci)

    with pytest.raises(MoveRejected) as raised:
        read_move(board, text)

    assert raised.value.kind == "already_played"


def test_the_reason_says_on_which_move_the_move_was_already_played() -> None:
    board = chess.Board("4k3/p7/8/8/8/8/8/4K3 b - - 0 3")  # black's turn on move 3
    for uci in ["a7a5", "e1e2"]:
        board.push_uci(uci)

    with pytest.raises(MoveRejected) as raised:
        read_move(board, "a5")

    assert raised.value.reason == (
        "a5 is not a legal move in this position. a5 was already played on move 3."
    )


def test_a_castling_already_played_is_recognised_in_any_spelling() -> None:
    board = position("4k3/8/8/8/8/8/8/4K2R w K - 0 1", "O-O", "Kd8", "Rf2", "Ke8")

    with pytest.raises(MoveRejected) as raised:
        read_move(board, "0-0")

    assert raised.value.kind == "already_played"


def test_an_ambiguity_hint_uses_the_rank_when_the_file_is_shared() -> None:
    board = chess.Board("4k3/8/8/R7/8/8/7K/R7 w - - 0 1")  # rooks on a1 and a5 both reach a3

    with pytest.raises(MoveRejected) as raised:
        read_move(board, "Ra3")

    assert raised.value.reason == (
        "Ra3 is ambiguous: more than one piece can make it. "
        "Add the origin file or rank (e.g. R1a3)."
    )


def test_a_capture_sign_on_a_move_that_captures_nothing_is_a_notation_mismatch() -> None:
    board = chess.Board("4k3/8/8/8/8/2B5/8/4K3 w - - 0 1")

    read = read_move(board, "Bxf6")

    assert read.move == chess.Move.from_uci("c3f6")
    assert board.san(read.move) == "Bf6"
    assert read.notation_mismatch is True


def test_a_check_sign_on_a_move_that_gives_no_check_is_a_notation_mismatch() -> None:
    board = chess.Board("4k3/5p2/8/8/8/8/8/4KR2 w - - 0 1")

    read = read_move(board, "Rxf7+")

    assert read.move == chess.Move.from_uci("f1f7")
    assert read.notation_mismatch is True


def test_an_omitted_check_sign_is_not_a_notation_mismatch() -> None:
    board = chess.Board("8/4k3/8/8/8/8/8/2B1K3 w - - 0 1")

    read = read_move(board, "Bg5")  # the move is Bg5+

    assert read.move == chess.Move.from_uci("c1g5")
    assert read.notation_mismatch is False


def test_an_omitted_check_sign_on_a_capture_is_not_a_notation_mismatch() -> None:
    board = chess.Board("8/8/8/B7/8/2p5/8/4k2K w - - 0 1")

    read = read_move(board, "Bxc3")  # the move is Bxc3+

    assert read.move == chess.Move.from_uci("a5c3")
    assert read.notation_mismatch is False


def test_capture_and_check_signs_on_a_move_that_is_neither_are_a_notation_mismatch() -> None:
    board = chess.Board("4k3/8/8/8/8/8/8/4KR2 w - - 0 1")

    read = read_move(board, "Rxf7+")  # f7 is empty and the rook there gives no check

    assert read.move == chess.Move.from_uci("f1f7")
    assert read.notation_mismatch is True


def test_a_mate_sign_on_a_move_that_only_gives_check_is_a_notation_mismatch() -> None:
    board = chess.Board("4k3/8/8/8/8/8/8/Q3K3 w - - 0 1")

    read = read_move(board, "Qa8#")  # check along the eighth rank, but the king can step away

    assert read.move == chess.Move.from_uci("a1a8")
    assert read.notation_mismatch is True


def test_a_check_sign_on_a_mating_move_is_not_a_notation_mismatch() -> None:
    board = position(START, "f3", "e5", "g4")

    read = read_move(board, "Qh4+")  # the move is Qh4#: mate is check

    assert read.move == chess.Move.from_uci("d8h4")
    assert read.notation_mismatch is False


@given(legal_positions())
def test_every_legal_move_is_read_from_san_and_uci(board: chess.Board) -> None:
    for move in board.legal_moves:
        assert read_move(board, board.san(move)).move == move
        assert read_move(board, move.uci()).move == move


@given(legal_positions(), st.text(max_size=12))
def test_any_text_is_read_as_a_legal_move_or_rejected(board: chess.Board, text: str) -> None:
    fen = board.fen()
    try:
        move = read_move(board, text).move
    except MoveRejected as rejected:
        reason = rejected.reason
        assert reason
    else:
        assert move in board.legal_moves
    assert board.fen() == fen  # an attempt never advances the board


# --- endings ------------------------------------------------------------------------------------


def test_an_ongoing_game_has_no_outcome() -> None:
    assert game_outcome(chess.Board()) is None


def test_a_fifty_move_draw_is_claimed_ahead_of_a_stalemating_move() -> None:
    # At 99 halfmoves White's one quiet move, Kb1, stalemates Black. The claim comes first (#284).
    board = chess.Board("7k/7P/5PP1/8/8/p7/P7/K7 w - - 99 80")

    assert game_outcome(board) == GameOutcome(GameResult("1/2-1/2"), Termination.FIFTY_MOVES, None)


def test_a_forfeit_loses_the_game_for_the_side_that_forfeited() -> None:
    assert forfeit_outcome(chess.WHITE) == GameOutcome(
        GameResult("0-1"), Termination.FORFEIT, chess.BLACK
    )
    assert forfeit_outcome(chess.BLACK) == GameOutcome(
        GameResult("1-0"), Termination.FORFEIT, chess.WHITE
    )


@pytest.mark.parametrize("path", sorted(PGN_FIXTURES.glob("*.pgn")), ids=lambda p: p.stem)
def test_golden_games_replay_to_their_recorded_ending_and_position(path: Path) -> None:
    with path.open(encoding="utf-8") as handle:
        game = chess.pgn.read_game(handle)
    assert game is not None
    board = game.board()
    for node in game.mainline():
        board.push(read_move(board, node.san()).move)

    outcome = game_outcome(board)
    expected = game.headers["KingsTurnTermination"]
    if expected == "ongoing":
        assert outcome is None
    else:
        assert outcome is not None
        assert outcome.termination == Termination(expected)
        assert outcome.result == game.headers["Result"]
    assert board.fen() == game.headers["FinalFEN"]


@given(legal_positions())
def test_the_recorded_moves_rebuild_the_final_position(board: chess.Board) -> None:
    played = [move.uci() for move in board.move_stack]

    assert replay(chess.STARTING_FEN, played).fen() == board.fen()


@given(legal_positions())
def test_an_outcome_is_reported_exactly_when_the_game_has_ended(board: chess.Board) -> None:
    outcome = game_outcome(board)

    assert (outcome is None) == (board.outcome(claim_draw=True) is None)
    if outcome is not None and outcome.termination == Termination.CHECKMATE:
        assert outcome.winner == (not board.turn)


def test_a_bishop_move_is_not_reported_as_the_pawn_move_with_the_same_letters() -> None:
    # A pawn took on c3; white has no bishop.
    board = position("4k3/8/8/8/8/2p5/1P6/4K3 w - - 0 1", "bxc3", "Kd7")

    with pytest.raises(MoveRejected) as raised:
        read_move(board, "Bxc3")

    assert raised.value.kind == "no_own_piece"
