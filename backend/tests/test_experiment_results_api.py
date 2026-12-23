"""An Experiment's results (#31, seam 1): the leaderboard and the head-to-head matrix.

The three Games g1, g2 and g3 are the ones ``played_experiment.py`` lists. Every
expected value is worked by hand below from the fake's fixed replies (100 input and 20 output
tokens, 5 ms per model call), the Price table and the Referee's scripted lines.
"""

from collections.abc import Iterator
from decimal import Decimal
from typing import Any

import pytest

from app_client import UNKNOWN_ID, AppClient, app_client
from fakes import FakeModelClient, FakeReferee, Reply, submit_move, tool_call
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import EXPERIMENT_ID, seed_slice_one
from known_games import FOOLS_MATE, FOOLS_MATE_LINES
from played_experiment import (
    GPT,
    LLAMA,
    agent_ids,
    play,
    play_three_games,
    play_unevaluated,
    three_games_client,
)


@pytest.fixture
def api(database: Database) -> Iterator[AppClient]:
    with three_games_client(database) as client:
        yield client


def results(api: AppClient) -> dict[str, Any]:
    response = api.get(f"/api/experiments/{EXPERIMENT_ID}/results")
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def row(body: dict[str, Any], model: str) -> dict[str, Any]:
    leaderboard: list[dict[str, Any]] = body["leaderboard"]
    [found] = [r for r in leaderboard if r["agent"]["name"].startswith(model)]
    return found


@pytest.fixture
def played_results(api: AppClient) -> dict[str, Any]:
    """The results after the three Games."""
    play_three_games(api)
    return results(api)


def test_the_leaderboard_counts_results_and_forfeits(played_results: dict[str, Any]) -> None:
    gpt, llama = row(played_results, GPT), row(played_results, LLAMA)

    assert (gpt["wins"], gpt["draws"], gpt["losses"], gpt["score"], gpt["games"]) == (
        1,
        0,
        2,
        1.0,
        3,
    )
    assert (llama["wins"], llama["draws"], llama["losses"], llama["score"], llama["games"]) == (
        2,
        0,
        1,
        2.0,
        3,
    )
    assert (gpt["forfeits"], llama["forfeits"]) == (1, 0)


def test_each_agent_is_named_with_its_model(played_results: dict[str, Any]) -> None:
    models = {r["agent"]["name"]: r["agent"]["model"] for r in played_results["leaderboard"]}

    assert models == {
        "gpt-4.1-mini · native-bare-v1": "gpt-4.1-mini",
        "Llama-3.3-70B-Instruct · native-bare-v1": "Llama-3.3-70B-Instruct",
    }


def test_ratings_are_bradley_terry_with_a_pair_bootstrap_interval(
    played_results: dict[str, Any],
) -> None:
    # Llama scored 2 of 3. With the virtual draws, theta_GPT = -theta_Llama = -t and
    # 2 + 1/2 = 3·sigma(2t) + sigma(t) gives t = 0.29299 by bisection: 1500 ± 400·t/ln 10.
    # The bootstrap draws two units from {g1+g2 (1-1), g3 (Llama wins)}: both the pair (p = 1/4)
    # gives 1500, both g3 (p = 1/4) gives Llama 2-0, which is 1675.80 (test_ratings.py).
    gpt, llama = row(played_results, GPT)["rating"], row(played_results, LLAMA)["rating"]

    assert llama["rating"] == pytest.approx(1550.89, abs=0.01)
    assert gpt["rating"] == pytest.approx(1449.11, abs=0.01)
    assert (llama["lower"], llama["upper"]) == (
        pytest.approx(1500),
        pytest.approx(1675.80, abs=0.01),
    )
    assert (gpt["lower"], gpt["upper"]) == (pytest.approx(1324.20, abs=0.01), pytest.approx(1500))


def test_a_rating_from_fewer_than_10_games_is_provisional(
    played_results: dict[str, Any],
) -> None:
    assert [r["rating"]["is_provisional"] for r in played_results["leaderboard"]] == [True, True]


def test_rates_are_per_turn_and_per_100_turns(played_results: dict[str, Any]) -> None:
    # GPT: 5 Turns (2 + 2 + the forfeited one), 4 Moves, 8 model calls each with one tool call,
    # 4 Illegal move attempts (1 in g2, 3 in g3). Llama: 5 Turns, 5 Moves, 5 model calls.
    gpt, llama = row(played_results, GPT), row(played_results, LLAMA)

    assert (gpt["turns"], llama["turns"]) == (5, 5)
    assert gpt["illegal_move_attempts_per_100_turns"] == pytest.approx(80)
    assert llama["illegal_move_attempts_per_100_turns"] == pytest.approx(0)
    assert gpt["malformed_tool_calls_per_100_turns"] == pytest.approx(0)
    assert (gpt["tool_calls_per_turn"], llama["tool_calls_per_turn"]) == (
        pytest.approx(1.6),
        pytest.approx(1),
    )
    assert (gpt["latency_per_turn_ms"], llama["latency_per_turn_ms"]) == (
        pytest.approx(8),
        pytest.approx(5),
    )


def test_cost_per_move_is_the_agents_spend_over_its_moves(played_results: dict[str, Any]) -> None:
    # gpt-4.1-mini: 100 x $0.40/M + 20 x $1.60/M = $0.000072 per call, 8 calls over 4 Moves.
    # Llama: 120 x $0.71/M = $0.0000852 per call, 5 calls over 5 Moves.
    assert Decimal(row(played_results, GPT)["cost_per_move_usd"]) == Decimal("0.000144")
    assert Decimal(row(played_results, LLAMA)["cost_per_move_usd"]) == Decimal("0.0000852")


def test_illegal_attempts_are_counted_by_the_move_number_of_their_turn(
    played_results: dict[str, Any],
) -> None:
    # GPT's Turns on move 1: White in g1, Black in g2 (1 attempt) and g3 (3, then the Forfeit);
    # on move 2: g1 and g2. Llama's Turns on move 1: g1, g2, g3; on move 2: g1 and g2.
    assert row(played_results, GPT)["illegal_move_attempts_by_move_number"] == [
        {"move_number": 1, "turns": 3, "illegal_move_attempts": 4},
        {"move_number": 2, "turns": 2, "illegal_move_attempts": 0},
    ]
    assert row(played_results, LLAMA)["illegal_move_attempts_by_move_number"] == [
        {"move_number": 1, "turns": 3, "illegal_move_attempts": 0},
        {"move_number": 2, "turns": 2, "illegal_move_attempts": 0},
    ]


def test_move_quality_comes_from_each_games_evaluation_set(played_results: dict[str, Any]) -> None:
    # Fool's mate judged by the scripted lines: f3 Inaccuracy (90 cp lost), e5 Best (10),
    # g4 Blunder (950), Qh4# Great (0). GPT played all four (White in g1, Black in g2); Llama
    # played them too and f3 once more in g3.
    gpt, llama = row(played_results, GPT), row(played_results, LLAMA)

    assert gpt["move_classes"] == {
        "blunder": 1,
        "mistake": 0,
        "inaccuracy": 1,
        "good": 0,
        "best": 1,
        "great": 1,
    }
    assert llama["move_classes"] == {
        "blunder": 1,
        "mistake": 0,
        "inaccuracy": 2,
        "good": 0,
        "best": 1,
        "great": 1,
    }
    assert gpt["average_centipawn_loss"] == pytest.approx((90 + 10 + 950 + 0) / 4)
    assert llama["average_centipawn_loss"] == pytest.approx((90 + 90 + 10 + 950 + 0) / 5)
    assert (gpt["blunders_per_100_moves"], llama["blunders_per_100_moves"]) == (
        pytest.approx(25),
        pytest.approx(20),
    )


# Each Move's Accuracy, by hand from the formula in ``docs/thesis/experiments.md`` and the scripted
# lines: f3 69.835, e5 96.987, g4 12.115, Qh4# 100. GPT played all four once; Llama played them
# once and f3 a second time (g3).
GPT_ACCURACY = 69.7342  # (69.835 + 96.987 + 12.115 + 100) / 4
LLAMA_ACCURACY = 69.7544  # (2 x 69.835 + 96.987 + 12.115 + 100) / 5


def test_accuracy_is_the_mean_of_the_agents_per_move_accuracy(
    played_results: dict[str, Any],
) -> None:
    assert row(played_results, GPT)["accuracy"] == pytest.approx(GPT_ACCURACY, abs=0.001)
    assert row(played_results, LLAMA)["accuracy"] == pytest.approx(LLAMA_ACCURACY, abs=0.001)


def test_accuracy_by_phase_puts_every_fools_mate_move_in_the_opening(
    played_results: dict[str, Any],
) -> None:
    # Fool's mate never leaves move 2 with all pieces on the board: no middlegame, no endgame.
    for model, accuracy in ((GPT, GPT_ACCURACY), (LLAMA, LLAMA_ACCURACY)):
        assert row(played_results, model)["accuracy_by_phase"] == {
            "opening": pytest.approx(accuracy, abs=0.001),
            "middlegame": None,
            "endgame": None,
        }


@pytest.fixture
def board_reading_api(database: Database) -> Iterator[AppClient]:
    """Fool's mate, GPT White, Llama Black. GPT's first Turn calls ``get_board`` before its move:
    the seeded bare Harness has no such Tool, so the call is Malformed, but it is still a call of
    that name."""
    seed_slice_one(database)
    script = [
        Reply(tool_calls=(tool_call("get_board", {}),)),
        *(submit_move(move) for move in FOOLS_MATE),
    ]
    with app_client(
        database, FakeModelClient(script), referee=FakeReferee(FOOLS_MATE_LINES)
    ) as client:
        play(client, GPT, LLAMA)
        yield client


def test_tool_use_counts_calls_of_each_tool_per_turn(board_reading_api: AppClient) -> None:
    # GPT: 2 Turns, get_board once and submit_move twice. Llama: 2 Turns, submit_move twice.
    body = results(board_reading_api)

    assert row(body, GPT)["tool_calls_per_turn_by_tool"] == {
        "get_board": pytest.approx(0.5),
        "submit_move": pytest.approx(1),
    }
    assert row(body, LLAMA)["tool_calls_per_turn_by_tool"] == {"submit_move": pytest.approx(1)}


def test_tool_sequences_list_each_turns_calls_in_order_most_common_first(
    board_reading_api: AppClient,
) -> None:
    body = results(board_reading_api)

    assert row(body, GPT)["tool_sequences"] == [
        {"tools": ["get_board", "submit_move"], "turns": 1},
        {"tools": ["submit_move"], "turns": 1},
    ]
    assert row(body, LLAMA)["tool_sequences"] == [{"tools": ["submit_move"], "turns": 2}]


def test_the_head_to_head_matrix_counts_each_agents_results_against_each_other(
    api: AppClient,
) -> None:
    play_three_games(api)
    ids = agent_ids(api)

    cells = results(api)["head_to_head"]

    assert sorted(
        (c["agent_id"], c["opponent_id"], c["wins"], c["draws"], c["losses"]) for c in cells
    ) == sorted([(ids[GPT], ids[LLAMA], 1, 0, 2), (ids[LLAMA], ids[GPT], 2, 0, 1)])


def test_every_finished_game_evaluated_leaves_none_awaiting(played_results: dict[str, Any]) -> None:
    assert played_results["games_awaiting_evaluation"] == 0


def test_a_finished_game_without_an_evaluation_set_is_awaiting_evaluation(
    database: Database,
) -> None:
    # Without a Referee the worker plays Games but evaluates none.
    seed_slice_one(database)
    with app_client(database, FakeModelClient(submit_move(m) for m in FOOLS_MATE)) as no_referee:
        play_unevaluated(no_referee, GPT, LLAMA)

        body = results(no_referee)

    assert body["games_awaiting_evaluation"] == 1
    assert row(body, LLAMA)["wins"] == 1
    assert row(body, LLAMA)["accuracy"] is None


def test_an_experiment_without_finished_games_rates_everyone_1500(api: AppClient) -> None:
    leaderboard = results(api)["leaderboard"]

    assert [(leader["games"], leader["rating"]["rating"]) for leader in leaderboard] == [
        (0, pytest.approx(1500))
    ] * 2


def test_an_experiment_without_finished_games_has_no_accuracy_tool_use_or_head_to_head(
    api: AppClient,
) -> None:
    body = results(api)

    assert [
        (leader["accuracy"], leader["tool_calls_per_turn"]) for leader in body["leaderboard"]
    ] == [(None, None)] * 2
    assert body["head_to_head"] == []


def test_results_of_an_unknown_experiment_are_404(api: AppClient) -> None:
    response = api.get(f"/api/experiments/{UNKNOWN_ID}/results")

    assert (response.status_code, response.json()["code"]) == (404, "no_such_experiment")
