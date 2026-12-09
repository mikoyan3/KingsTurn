"""Bradley-Terry Ratings (seam 2, research design §12).

Expected values are worked independently of the code: by symmetry, from the model's own equations,
or solved by hand as each comment shows.
"""

import math
from uuid import UUID

import chess
import pytest

from kingsturn.domain.ratings import Rating, ScoredGame, rate

A = UUID(int=1)
B = UUID(int=2)
C = UUID(int=3)
WHITE_WINS, BLACK_WINS, DRAW = "1-0", "0-1", "1/2-1/2"


def game(white: UUID, black: UUID, result: str, fen: str = chess.STARTING_FEN) -> ScoredGame:
    return ScoredGame(white=white, black=black, start_fen=fen, result=result)


def test_agents_who_split_their_games_are_both_rated_1500() -> None:
    ratings = rate([A, B], [game(A, B, WHITE_WINS), game(B, A, WHITE_WINS)])

    assert ratings[A].rating == pytest.approx(1500)
    assert ratings[B].rating == pytest.approx(1500)


def test_an_agent_that_lost_every_game_still_has_a_finite_rating() -> None:
    # Each Agent also draws once with a virtual average Agent (gamma 1). By symmetry gamma_A = x,
    # gamma_B = 1/x, and A's score 2 + 1/2 = 2x/(x + 1/x) + x/(x + 1) gives x = 2.7511 by bisection:
    # 1500 ± 400·log10(x).
    ratings = rate([A, B], [game(A, B, WHITE_WINS), game(B, A, BLACK_WINS)])

    assert ratings[A].rating == pytest.approx(1675.80, abs=0.01)
    assert ratings[B].rating == pytest.approx(1324.20, abs=0.01)


def test_a_draw_counts_as_half_a_win() -> None:
    # A scores 3 of 4 (two wins, two draws): the same equations as 3 wins and 1 loss,
    # 3 + 1/2 = 4x/(x + 1/x) + x/(x + 1), give x = 1.6071 by bisection.
    games = [game(A, B, WHITE_WINS), game(B, A, BLACK_WINS), game(A, B, DRAW), game(B, A, DRAW)]

    ratings = rate([A, B], games)

    assert ratings[A].rating == pytest.approx(1582.42, abs=0.01)
    assert ratings[B].rating == pytest.approx(1417.58, abs=0.01)


def test_a_rating_lies_inside_its_95_percent_interval() -> None:
    games = [
        game(A, B, WHITE_WINS),
        game(B, A, BLACK_WINS),
        game(A, B, DRAW),
        game(B, A, WHITE_WINS),
    ]

    ratings = rate([A, B], games)

    for rating in ratings.values():
        assert rating.lower < rating.rating < rating.upper


def test_game_pairs_are_resampled_whole_so_colour_balanced_pairs_give_no_spread() -> None:
    # White wins every Game, so every Game pair is 1-1. Resampling whole pairs can never tip the
    # balance; resampling single Games would.
    second_fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
    games = [
        game(A, B, WHITE_WINS),
        game(B, A, WHITE_WINS),
        game(A, B, WHITE_WINS, second_fen),
        game(B, A, WHITE_WINS, second_fen),
    ]

    ratings = rate([A, B], games)

    assert ratings[A].lower == pytest.approx(1500)
    assert ratings[A].upper == pytest.approx(1500)


def test_more_games_give_a_narrower_interval() -> None:
    few = [game(A, B, WHITE_WINS), game(B, A, BLACK_WINS), game(A, B, DRAW), game(B, A, DRAW)]

    width_few = interval_width(rate([A, B], few)[A])
    width_many = interval_width(rate([A, B], few * 6)[A])

    assert width_many < width_few


def interval_width(rating: Rating) -> float:
    return rating.upper - rating.lower


def test_a_rating_is_provisional_below_ten_games() -> None:
    nine_for_a = [game(A, B, DRAW)] * 9
    one_more = [game(A, C, DRAW)]

    nine = rate([A, B, C], nine_for_a)
    ten = rate([A, B, C], nine_for_a + one_more)

    assert (nine[A].games, nine[A].is_provisional) == (9, True)
    assert (ten[A].games, ten[A].is_provisional) == (10, False)
    assert (ten[C].games, ten[C].is_provisional) == (1, True)


def test_with_three_agents_each_expected_score_equals_its_actual_score() -> None:
    # The Bradley-Terry fit is the point where every Agent's expected score, by the Elo formula
    # 1 / (1 + 10^((r_opponent - r) / 400)), equals its actual score; the virtual draw with the
    # reference Agent counts on both sides.
    games = [
        game(A, B, WHITE_WINS),
        game(B, A, DRAW),
        game(A, C, WHITE_WINS),
        game(C, A, BLACK_WINS),
        game(B, C, DRAW),
        game(C, B, WHITE_WINS),
    ]
    actual = {A: 3.5 + 0.5, B: 1.0 + 0.5, C: 1.5 + 0.5}

    ratings = {agent: r.rating for agent, r in rate([A, B, C], games).items()}

    def expected(agent: UUID, opponent_rating: float) -> float:
        return 1 / (1 + 10 ** ((opponent_rating - ratings[agent]) / 400))

    def expected_from_games(agent: UUID) -> float:
        opponents = [
            g.black if g.white == agent else g.white for g in games if agent in (g.white, g.black)
        ]
        return sum(expected(agent, ratings[o]) for o in opponents)

    # The virtual reference sits at one Rating for all; A's equation gives it, B's and C's must
    # then hold with it: expected = 1 / (1 + 10^((v - r) / 400)) solved for v.
    virtual_expected_for_a = actual[A] - expected_from_games(A)
    reference = ratings[A] + 400 * math.log10(1 / virtual_expected_for_a - 1)
    for agent in (B, C):
        score = expected_from_games(agent) + expected(agent, reference)
        assert score == pytest.approx(actual[agent], abs=1e-6)
    assert sum(ratings.values()) / 3 == pytest.approx(1500)
