"""The Opening suite and Game pairs (#26): which Games are queued, from where, with which colours.

Pure domain: ``schedule_game_pairs`` and ``schedule_round_robin`` turn Agents and an Opening suite
into the seats of the Games to queue, in queue order. The HTTP route that queues them is tested in
``test_game_queue_api.py``.
"""

from uuid import uuid4

import chess
import pytest

from game_seats import in_memory_seats
from kingsturn.domain.games import GameSeats, schedule_game_pairs, schedule_round_robin
from kingsturn.domain.opening_suite import (
    OPENING_SUITE_V1,
    OpeningSuite,
    UnknownOpeningSuite,
    opening_suite,
)

SEATS = in_memory_seats()
A, B = SEATS.white, SEATS.black
EXPERIMENT = SEATS.experiment_id


def colours(games: list[GameSeats]) -> list[tuple[str, str]]:
    return [(game.white.name, game.black.name) for game in games]


def test_two_game_pairs_are_four_games_with_colours_swapped_from_the_first_two_positions() -> None:
    games = schedule_game_pairs(EXPERIMENT, A, B, OPENING_SUITE_V1, pairs=2)

    first, second = OPENING_SUITE_V1.positions[:2]
    assert [game.start_fen for game in games] == [first.fen, first.fen, second.fen, second.fen]
    assert colours(games) == [(A.name, B.name), (B.name, A.name)] * 2
    assert {game.experiment_id for game in games} == {EXPERIMENT}


def test_more_pairs_than_positions_start_the_suite_again() -> None:
    suite = OPENING_SUITE_V1
    games = schedule_game_pairs(EXPERIMENT, A, B, suite, pairs=len(suite.positions) + 1)

    assert games[-1].start_fen == suite.positions[0].fen


@pytest.mark.parametrize("pairs", [0, -1])
def test_a_schedule_needs_at_least_one_pair(pairs: int) -> None:
    with pytest.raises(ValueError, match="at least one"):
        schedule_game_pairs(EXPERIMENT, A, B, OPENING_SUITE_V1, pairs=pairs)


def test_a_round_robin_plays_every_pairing_of_distinct_agents_from_the_same_positions() -> None:
    c = SEATS.white.__class__(id=uuid4(), name="C", model="m", harness=A.harness)

    games = schedule_round_robin(EXPERIMENT, [A, B, c], OPENING_SUITE_V1, pairs=1)

    start = OPENING_SUITE_V1.positions[0].fen
    assert colours(games) == [
        (A.name, B.name),
        (B.name, A.name),
        (A.name, c.name),
        (c.name, A.name),
        (B.name, c.name),
        (c.name, B.name),
    ]
    assert {game.start_fen for game in games} == {start}


def test_a_round_robin_needs_two_agents() -> None:
    with pytest.raises(ValueError, match="two Agents"):
        schedule_round_robin(EXPERIMENT, [A], OPENING_SUITE_V1, pairs=1)


def test_suite_v1_starts_with_the_standard_position_and_has_distinct_legal_positions() -> None:
    positions = OPENING_SUITE_V1.positions

    assert positions[0].fen == chess.STARTING_FEN
    assert len({position.fen for position in positions}) == len(positions) >= 8
    for position in positions:
        board = chess.Board(position.fen)
        assert board.is_valid()
        assert not board.is_game_over()
        # A few moves deep and balanced in material: the suite gives no side a head start.
        assert len(position.moves_san) <= 10
        assert _material(board, chess.WHITE) == _material(board, chess.BLACK)


def test_suites_are_found_by_version() -> None:
    assert opening_suite("v1") is OPENING_SUITE_V1
    assert isinstance(OPENING_SUITE_V1, OpeningSuite)
    with pytest.raises(UnknownOpeningSuite):
        opening_suite("v0")


def _material(board: chess.Board, colour: chess.Color) -> int:
    values = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9}
    return sum(len(board.pieces(piece, colour)) * value for piece, value in values.items())
