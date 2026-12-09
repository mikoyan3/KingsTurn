"""Game phases (#32, research design §19): which phase of the Game a position before a Move is in.

The boundaries are the decision in research design §19: an endgame has at most six queens, rooks,
bishops and knights on the board, both sides together; otherwise the opening runs to move 10 and the
middlegame follows.
"""

import chess
import pytest

from kingsturn.domain.game_phases import GamePhase, game_phase

# Seven pieces besides kings and pawns each, a middlegame move number.
MIDDLEGAME_FEN = "r1bq1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 11"
# A rook and a knight each: 4 pieces besides kings and pawns.
ROOK_AND_KNIGHT_EACH = "4k3/pp1n1ppp/8/8/8/8/PP1N1PPP/R3K2r w - - 0 {move}"
# Three pieces each: 6 together, the most an endgame has.
THREE_EACH = "r1b1k3/pp1n1ppp/8/8/8/8/PP1N1PPP/R1B1K3 w - - 0 30"
# Four for White, three for Black: 7, one too many.
SEVEN = "r1b1k3/pp1n1ppp/8/8/8/8/PP1N1PPP/R1B1K1N1 w - - 0 30"


def test_the_start_position_is_the_opening() -> None:
    assert game_phase(chess.STARTING_FEN) == GamePhase.OPENING


def test_move_10_is_still_the_opening_and_move_11_the_middlegame() -> None:
    move_10 = MIDDLEGAME_FEN.replace(" 11", " 10")

    assert game_phase(move_10) == GamePhase.OPENING
    assert game_phase(MIDDLEGAME_FEN) == GamePhase.MIDDLEGAME


@pytest.mark.parametrize("fen", [THREE_EACH, ROOK_AND_KNIGHT_EACH.format(move=40)])
def test_six_pieces_or_fewer_besides_kings_and_pawns_is_the_endgame(fen: str) -> None:
    assert game_phase(fen) == GamePhase.ENDGAME


def test_seven_pieces_besides_kings_and_pawns_is_not_yet_the_endgame() -> None:
    assert game_phase(SEVEN) == GamePhase.MIDDLEGAME


def test_an_endgame_position_early_in_the_game_is_the_endgame_not_the_opening() -> None:
    assert game_phase(ROOK_AND_KNIGHT_EACH.format(move=5)) == GamePhase.ENDGAME
