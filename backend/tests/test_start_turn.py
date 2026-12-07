"""Starting a Turn record from a position: ply, colour, Agent and FEN (ticket #102, spec #92).

The Agent loop, the Game runner and the stale-Game sweep all start a Turn record for the side to
move in a position. This pins what that record says, from a position after a few moves.
"""

import chess

from game_seats import in_memory_seats
from kingsturn.domain.turns import start_turn


def test_a_turn_record_for_the_side_to_move_has_its_ply_colour_agent_and_fen() -> None:
    seats = in_memory_seats()
    board = chess.Board()
    for uci in ("e2e4", "e7e5", "g1f3"):
        board.push_uci(uci)

    turn = start_turn(seats.black, board, "your move")

    assert (turn.ply, turn.color, turn.agent_id, turn.fen_before, turn.turn_message) == (
        4,
        "black",
        seats.black.id,
        "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2",
        "your move",
    )
    assert (turn.outcome, turn.move_uci, turn.infrastructure_events) == (None, None, [])


def test_a_turn_record_from_the_start_is_ply_one_for_white() -> None:
    seats = in_memory_seats()

    turn = start_turn(seats.white, chess.Board())

    assert (turn.ply, turn.color, turn.agent_id, turn.fen_before, turn.turn_message) == (
        1,
        "white",
        seats.white.id,
        chess.STARTING_FEN,
        "",
    )
