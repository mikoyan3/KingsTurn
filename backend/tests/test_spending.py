"""Spending caps (#27, research design §9): a conservative per-Game estimate and the cap check.

Expected values are worked by hand from the current Price table (v2, USD per 1M tokens) and the
agreed assumptions: 3 model calls per Turn, 6,000 input tokens per call, the Harness's
``max_output_tokens`` as output, 60 Turns per side; a measured cost per Turn x 1.5 replaces the
assumption once the Agent has played.
"""

from dataclasses import replace
from decimal import Decimal

from game_seats import in_memory_seats
from kingsturn.domain.spending import check_spending_caps, cost_per_move, estimate_game_cost


def test_a_game_between_agents_that_have_not_played_is_estimated_from_a_typical_turn() -> None:
    seats = in_memory_seats()  # gpt-4.1-mini (White) vs Llama-3.3-70B-Instruct, 8000 output tokens

    estimate = estimate_game_cost(seats.white, seats.black, measured_cost_per_turn={})

    # gpt-4.1-mini: (6000 x 0.40 + 8000 x 1.60) / 1M = 0.0152 per call, x 3 x 60 = 2.736
    # Llama-3.3-70B: (6000 x 0.71 + 8000 x 0.71) / 1M = 0.00994 per call, x 3 x 60 = 1.7892
    assert estimate == Decimal("4.5252")


def test_a_measured_cost_per_turn_replaces_the_assumption_with_a_margin() -> None:
    seats = in_memory_seats()

    estimate = estimate_game_cost(
        seats.white, seats.black, measured_cost_per_turn={seats.white.id: Decimal("0.002")}
    )

    # White measured: 0.002 x 1.5 x 60 = 0.18; Black still assumed: 1.7892
    assert estimate == Decimal("1.9692")


def test_a_game_within_both_caps_may_start() -> None:
    refusal = check_spending_caps(
        estimate=Decimal("4.00"),
        experiment_spend=Decimal("5.00"),
        experiment_cap=Decimal(10),
        global_spend=Decimal("20.00"),
        global_cap=Decimal(60),
    )

    assert refusal is None


def test_a_game_that_would_exceed_the_experiment_cap_is_refused_with_a_readable_reason() -> None:
    refusal = check_spending_caps(
        estimate=Decimal("4.5252"),
        experiment_spend=Decimal("6.00"),
        experiment_cap=Decimal(10),
        global_spend=Decimal("6.00"),
        global_cap=Decimal(60),
    )

    assert refusal == (
        "The Experiment's Spending cap would be exceeded: $6.00 spent + $4.53 estimated "
        "for the next Game > $10.00."
    )


def test_a_reached_global_cap_refuses_every_game() -> None:
    refusal = check_spending_caps(
        estimate=Decimal("0.01"),
        experiment_spend=Decimal(0),
        experiment_cap=Decimal(10),
        global_spend=Decimal("60.02"),
        global_cap=Decimal(60),
    )

    assert refusal == (
        "The global Spending cap would be exceeded: $60.02 spent + $0.01 estimated "
        "for the next Game > $60.00."
    )


def test_a_game_whose_cost_cannot_be_estimated_is_refused() -> None:
    seats = in_memory_seats()
    unpriced = replace(seats.white, model="some-new-model")

    estimate = estimate_game_cost(unpriced, seats.black, measured_cost_per_turn={})
    refusal = check_spending_caps(
        estimate=estimate,
        experiment_spend=Decimal(0),
        experiment_cap=Decimal(10),
        global_spend=Decimal(0),
        global_cap=Decimal(60),
    )

    assert estimate is None
    assert refusal == (
        "The next Game's cost cannot be estimated: a Model has no price in the Price table."
    )


def test_cost_per_move_is_the_spend_over_the_moves() -> None:
    # The Cost tab (#33): the spend over the Moves, like the leaderboard's (research design §19).
    assert cost_per_move(Decimal("0.0003"), moves=4, unpriced_model_calls=0) == Decimal("0.000075")


def test_cost_per_move_is_unknown_without_a_move_or_with_an_unpriced_call() -> None:
    assert cost_per_move(Decimal(0), moves=0, unpriced_model_calls=0) is None
    assert cost_per_move(Decimal("0.0003"), moves=4, unpriced_model_calls=1) is None


def test_cost_per_move_has_the_scale_of_a_stored_cost() -> None:
    # A JSON decimal string, never 28 digits or exponent form ("3.3E-11").
    assert str(cost_per_move(Decimal(1), moves=3, unpriced_model_calls=0)) == "0.3333333333"
    assert str(cost_per_move(Decimal("0E-10"), moves=3, unpriced_model_calls=0)) == "0"
