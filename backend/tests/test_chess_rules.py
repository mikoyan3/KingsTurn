"""The chess rules seam: reading a submitted move, Game endings and replay (domain, no I/O).

Example tests pin the reasons an Agent is told; property tests (hypothesis) check the rules on
random legal positions; golden PGNs pin every kind of ending and the special moves.
"""

from pathlib import Path

import chess
import chess.pgn
import pytest
from hypothesis import given
from hypothesis import strategies as st

from kingsturn.domain.chess_rules import (
    GameOutcome,
    MoveRejected,
    Termination,
    forfeit_outcome,
    game_outcome,
    read_move,
    replay,
)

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
    assert read_move(chess.Board(), text) == chess.Move.from_uci("e2e4")


def test_san_check_and_mate_marks_are_accepted() -> None:
    board = chess.Board()
    for san in ["f3", "e5", "g4"]:
        board.push_san(san)

    assert read_move(board, "Qh4#") == chess.Move.from_uci("d8h4")
    assert read_move(board, "Qh4+") == chess.Move.from_uci("d8h4")


def test_castling_is_read_in_every_common_spelling() -> None:
    board = chess.Board("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1")

    for text in ["O-O", "0-0", "e1g1"]:
        assert read_move(board, text) == chess.Move.from_uci("e1g1")


@pytest.mark.parametrize(
    ("text", "reason"),
    [
        ("", "No move was given."),
        ("   ", "No move was given."),
        ("e5", "e5 is not a legal move in this position."),
        ("e2e5", "e2e5 is not a legal move in this position."),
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
        "Add the origin file or rank (e.g. Nhg3)."
    )


def test_a_move_that_leaves_the_king_in_check_says_so() -> None:
    board = chess.Board("4k3/8/8/8/8/8/4r3/4K2R w K - 0 1")  # the e2 rook gives check

    with pytest.raises(MoveRejected) as raised:
        read_move(board, "h1h8")

    assert raised.value.reason == (
        "h1h8 is not a legal move in this position: it would leave your king in check."
    )


@given(legal_positions())
def test_every_legal_move_is_read_from_san_and_uci(board: chess.Board) -> None:
    for move in board.legal_moves:
        assert read_move(board, board.san(move)) == move
        assert read_move(board, move.uci()) == move


@given(legal_positions(), st.text(max_size=12))
def test_any_text_is_read_as_a_legal_move_or_rejected(board: chess.Board, text: str) -> None:
    fen = board.fen()
    try:
        move = read_move(board, text)
    except MoveRejected as rejected:
        reason = rejected.reason
        assert reason
    else:
        assert move in board.legal_moves
    assert board.fen() == fen  # an attempt never advances the board


# --- endings ------------------------------------------------------------------------------------


def test_an_ongoing_game_has_no_outcome() -> None:
    assert game_outcome(chess.Board()) is None


def test_a_forfeit_loses_the_game_for_the_side_that_forfeited() -> None:
    assert forfeit_outcome(chess.WHITE) == GameOutcome("0-1", Termination.FORFEIT, chess.BLACK)
    assert forfeit_outcome(chess.BLACK) == GameOutcome("1-0", Termination.FORFEIT, chess.WHITE)


@pytest.mark.parametrize("path", sorted(PGN_FIXTURES.glob("*.pgn")), ids=lambda p: p.stem)
def test_golden_games_replay_to_their_recorded_ending_and_position(path: Path) -> None:
    with path.open(encoding="utf-8") as handle:
        game = chess.pgn.read_game(handle)
    assert game is not None
    board = game.board()
    for node in game.mainline():
        board.push(read_move(board, node.san()))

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
