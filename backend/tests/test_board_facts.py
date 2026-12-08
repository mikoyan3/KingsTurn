"""Facts about one position, from the rules of chess only (#168, the giveaway rule of ADR-0009).

The Turn's Tools turn these into text (their exact wording is pinned by the golden Tool texts);
here the facts themselves are checked on worked positions.
"""

import chess

from kingsturn.domain.board_facts import Attacker, attackers, material, occurrences
from kingsturn.domain.sides import color_name, side_name

# Black has just played b7-b5 past White's c5 pawn; White's e2 knight is pinned by the e8 rook.
PIN_AND_EN_PASSANT = "4r1k1/8/8/1pP5/8/8/4N3/4K3 w - b6 0 1"


def played(*sans: str) -> chess.Board:
    board = chess.Board()
    for san in sans:
        board.push_san(san)
    return board


def test_material_counts_pawn_1_minor_3_rook_5_queen_9_and_no_king() -> None:
    assert material(chess.Board(), chess.WHITE) == 39
    after_a_capture = played("e4", "d5", "exd5")
    assert material(after_a_capture, chess.WHITE) == 39
    assert material(after_a_capture, chess.BLACK) == 38


def test_occurrences_count_the_current_position_and_its_repetitions() -> None:
    assert occurrences(chess.Board()) == 1
    shuffle = ("Nf3", "Nf6", "Ng1", "Ng8")
    assert occurrences(played(*shuffle)) == 2
    assert occurrences(played(*shuffle, *shuffle)) == 3
    assert occurrences(played(*shuffle, "Nf3")) == 2


def test_attackers_are_listed_by_square_with_pins_and_en_passant_marked() -> None:
    assert attackers(chess.Board(), chess.WHITE, chess.F3) == (
        Attacker(chess.KNIGHT, chess.G1),
        Attacker(chess.PAWN, chess.E2),
        Attacker(chess.PAWN, chess.G2),
    )
    board = chess.Board(PIN_AND_EN_PASSANT)
    assert attackers(board, chess.WHITE, chess.D4) == (
        Attacker(chess.KNIGHT, chess.E2, pinned=True),
    )
    assert attackers(board, chess.WHITE, chess.B5) == (
        Attacker(chess.PAWN, chess.C5, en_passant=True),
    )
    assert attackers(board, chess.BLACK, chess.D4) == ()


def test_a_side_is_named_lowercase_when_recorded_and_capitalised_in_text() -> None:
    assert (color_name(chess.WHITE), color_name(chess.BLACK)) == ("white", "black")
    assert (side_name(chess.WHITE), side_name(chess.BLACK)) == ("White", "Black")
