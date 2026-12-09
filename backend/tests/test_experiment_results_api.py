"""An Experiment's results (#31, seam 1): the leaderboard and the head-to-head matrix.

Three Games are played by the worker with the fake Model against real PostgreSQL, and evaluated
with the scripted fake Referee (``known_games.FOOLS_MATE_LINES``), so no Stockfish is needed:

- g1: G (gpt-4.1-mini) White, L (Llama) Black, Fool's mate: L wins.
- g2: L White, G Black, Fool's mate again, but G first tries the illegal ``e4``: G wins.
- g3: L White plays ``f3``, then G tries ``e4`` three times and forfeits: L wins.

Every expected value is worked by hand below from the fake's fixed replies (100 input and 20
output tokens, 5 ms per model call), the Price table and the Referee's scripted lines.
"""

import time
from collections.abc import Iterator
from decimal import Decimal
from typing import Any

import pytest

from app_client import AppClient, app_client, wait_until_over
from fakes import FakeModelClient, FakeReferee, Reply, submit_move, tool_call
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import EXPERIMENT_ID, seed_slice_one
from known_games import FOOLS_MATE, FOOLS_MATE_LINES

G, L = "gpt-4.1-mini", "Llama-3.3-70B-Instruct"
ILLEGAL = "e4"  # a Black pawn on e7 cannot reach e4
EVALUATION_TIMEOUT_SECONDS = 10


@pytest.fixture
def api(database: Database) -> Iterator[AppClient]:
    seed_slice_one(database)
    script = [
        *("f3", "e5", "g4", "Qh4#"),  # g1
        *("f3", ILLEGAL, "e5", "g4", "Qh4#"),  # g2
        *("f3", ILLEGAL, ILLEGAL, ILLEGAL),  # g3
    ]
    with app_client(
        database,
        FakeModelClient(submit_move(move) for move in script),
        referee=FakeReferee(FOOLS_MATE_LINES),
    ) as client:
        yield client


def agent_ids(api: AppClient) -> dict[str, str]:
    experiment = api.get(f"/api/experiments/{EXPERIMENT_ID}").json()
    return {agent["model"]: agent["id"] for agent in experiment["agents"]}


def play(api: AppClient, white: str, black: str) -> str:
    """Queue one Game, wait until it is over and its Evaluation set is stored; return its id."""
    ids = agent_ids(api)
    response = api.post(
        "/api/games",
        json={
            "experiment_id": str(EXPERIMENT_ID),
            "white_agent_id": ids[white],
            "black_agent_id": ids[black],
        },
    )
    assert response.status_code == 201, response.text
    game_id: str = response.json()["id"]
    wait_until_over(api, game_id)
    deadline = time.monotonic() + EVALUATION_TIMEOUT_SECONDS
    while not api.get(f"/api/games/{game_id}/evaluations").json():
        assert api.polls.wait_for_more(1), "the worker stopped polling"
        assert time.monotonic() < deadline, "the Game was never evaluated"
    return game_id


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
def played(api: AppClient) -> dict[str, Any]:
    play(api, G, L)
    play(api, L, G)
    play(api, L, G)
    return results(api)


def test_the_leaderboard_counts_results_and_forfeits(played: dict[str, Any]) -> None:
    g, l_ = row(played, G), row(played, L)

    assert (g["wins"], g["draws"], g["losses"], g["score"], g["games"]) == (1, 0, 2, 1.0, 3)
    assert (l_["wins"], l_["draws"], l_["losses"], l_["score"], l_["games"]) == (2, 0, 1, 2.0, 3)
    assert (g["forfeits"], l_["forfeits"]) == (1, 0)


def test_ratings_are_bradley_terry_with_a_pair_bootstrap_interval(played: dict[str, Any]) -> None:
    # L scored 2 of 3. With the virtual draws, theta_G = -theta_L = -t and
    # 2 + 1/2 = 3·sigma(2t) + sigma(t) gives t = 0.29299 by bisection: 1500 ± 400·t/ln 10.
    # The bootstrap draws two units from {g1+g2 (1-1), g3 (L wins)}: both the pair (p = 1/4)
    # gives 1500, both g3 (p = 1/4) gives L 2-0, which is 1675.80 (test_ratings.py).
    g, l_ = row(played, G)["rating"], row(played, L)["rating"]

    assert l_["rating"] == pytest.approx(1550.89, abs=0.01)
    assert g["rating"] == pytest.approx(1449.11, abs=0.01)
    assert (l_["lower"], l_["upper"]) == (pytest.approx(1500), pytest.approx(1675.80, abs=0.01))
    assert (g["lower"], g["upper"]) == (pytest.approx(1324.20, abs=0.01), pytest.approx(1500))
    assert g["is_provisional"]
    assert l_["is_provisional"]


def test_rates_are_per_turn_and_per_100_turns(played: dict[str, Any]) -> None:
    # G: 5 Turns (2 + 2 + the forfeited one), 4 Moves, 8 model calls each with one tool call,
    # 4 Illegal move attempts (1 in g2, 3 in g3). L: 5 Turns, 5 Moves, 5 model calls.
    g, l_ = row(played, G), row(played, L)

    assert (g["turns"], l_["turns"]) == (5, 5)
    assert g["illegal_move_attempts_per_100_turns"] == pytest.approx(80)
    assert l_["illegal_move_attempts_per_100_turns"] == pytest.approx(0)
    assert g["malformed_tool_calls_per_100_turns"] == pytest.approx(0)
    assert (g["tool_calls_per_turn"], l_["tool_calls_per_turn"]) == (
        pytest.approx(1.6),
        pytest.approx(1),
    )
    assert (g["latency_per_turn_ms"], l_["latency_per_turn_ms"]) == (
        pytest.approx(8),
        pytest.approx(5),
    )


def test_cost_per_move_is_the_agents_spend_over_its_moves(played: dict[str, Any]) -> None:
    # gpt-4.1-mini: 100 x $0.40/M + 20 x $1.60/M = $0.000072 per call, 8 calls over 4 Moves.
    # Llama: 120 x $0.71/M = $0.0000852 per call, 5 calls over 5 Moves.
    assert Decimal(row(played, G)["cost_per_move_usd"]) == Decimal("0.000144")
    assert Decimal(row(played, L)["cost_per_move_usd"]) == Decimal("0.0000852")


def test_illegal_attempts_are_counted_by_the_move_number_of_their_turn(
    played: dict[str, Any],
) -> None:
    # G's Turns on move 1: White in g1, Black in g2 (1 attempt) and g3 (3, then the Forfeit); on
    # move 2: g1 and g2. L's Turns on move 1: g1, g2, g3; on move 2: g1 and g2.
    assert row(played, G)["illegal_move_attempts_by_move_number"] == [
        {"move_number": 1, "turns": 3, "illegal_move_attempts": 4},
        {"move_number": 2, "turns": 2, "illegal_move_attempts": 0},
    ]
    assert row(played, L)["illegal_move_attempts_by_move_number"] == [
        {"move_number": 1, "turns": 3, "illegal_move_attempts": 0},
        {"move_number": 2, "turns": 2, "illegal_move_attempts": 0},
    ]


def test_move_quality_comes_from_each_games_evaluation_set(played: dict[str, Any]) -> None:
    # Fool's mate judged by the scripted lines: f3 Inaccuracy (90 cp lost), e5 Best (10),
    # g4 Blunder (950), Qh4# Great (0). G played all four (White in g1, Black in g2); L played
    # them too and f3 once more in g3.
    g, l_ = row(played, G), row(played, L)

    assert g["move_classes"] == {
        "blunder": 1,
        "mistake": 0,
        "inaccuracy": 1,
        "good": 0,
        "best": 1,
        "great": 1,
    }
    assert l_["move_classes"] == {
        "blunder": 1,
        "mistake": 0,
        "inaccuracy": 2,
        "good": 0,
        "best": 1,
        "great": 1,
    }
    assert g["average_centipawn_loss"] == pytest.approx((90 + 10 + 950 + 0) / 4)
    assert l_["average_centipawn_loss"] == pytest.approx((90 + 90 + 10 + 950 + 0) / 5)
    assert (g["blunders_per_100_moves"], l_["blunders_per_100_moves"]) == (
        pytest.approx(25),
        pytest.approx(20),
    )


def test_accuracy_is_the_mean_of_the_agents_per_move_accuracy(api: AppClient) -> None:
    game_ids = [play(api, G, L), play(api, L, G), play(api, L, G)]
    ids = agent_ids(api)
    per_move: dict[str, list[float]] = {ids[G]: [], ids[L]: []}
    for game_id in game_ids:
        game = api.get(f"/api/games/{game_id}").json()
        [evaluation] = api.get(f"/api/games/{game_id}/evaluations").json()
        for move in evaluation["moves"]:
            per_move[game[f"{move['color']}_agent"]["id"]].append(move["accuracy"])

    body = results(api)

    for model in (G, L):
        accuracies = per_move[ids[model]]
        assert row(body, model)["accuracy"] == pytest.approx(sum(accuracies) / len(accuracies))


def test_accuracy_by_phase_puts_every_fools_mate_move_in_the_opening(api: AppClient) -> None:
    # Fool's mate never leaves move 2 with all pieces on the board: no middlegame, no endgame.
    game_ids = [play(api, G, L), play(api, L, G), play(api, L, G)]
    ids = agent_ids(api)
    per_move: dict[str, list[float]] = {ids[G]: [], ids[L]: []}
    for game_id in game_ids:
        game = api.get(f"/api/games/{game_id}").json()
        [evaluation] = api.get(f"/api/games/{game_id}/evaluations").json()
        for move in evaluation["moves"]:
            per_move[game[f"{move['color']}_agent"]["id"]].append(move["accuracy"])

    body = results(api)

    for model in (G, L):
        accuracies = per_move[ids[model]]
        assert row(body, model)["accuracy_by_phase"] == {
            "opening": pytest.approx(sum(accuracies) / len(accuracies)),
            "middlegame": None,
            "endgame": None,
        }


@pytest.fixture
def looked(database: Database) -> Iterator[AppClient]:
    """Fool's mate, G White, L Black. G's first Turn calls ``get_board`` before its move: the seeded
    bare Harness has no such Tool, so the call is Malformed, but it is still a call of that name."""
    seed_slice_one(database)
    script = [
        Reply(tool_calls=(tool_call("get_board", {}),)),
        *(submit_move(move) for move in FOOLS_MATE),
    ]
    with app_client(
        database, FakeModelClient(script), referee=FakeReferee(FOOLS_MATE_LINES)
    ) as client:
        play(client, G, L)
        yield client


def test_tool_use_counts_calls_of_each_tool_per_turn(looked: AppClient) -> None:
    # G: 2 Turns, get_board once and submit_move twice. L: 2 Turns, submit_move twice.
    body = results(looked)

    assert row(body, G)["tool_calls_per_turn_by_tool"] == {
        "get_board": pytest.approx(0.5),
        "submit_move": pytest.approx(1),
    }
    assert row(body, L)["tool_calls_per_turn_by_tool"] == {"submit_move": pytest.approx(1)}


def test_tool_sequences_list_each_turns_calls_in_order_most_common_first(
    looked: AppClient,
) -> None:
    body = results(looked)

    assert row(body, G)["tool_sequences"] == [
        {"tools": ["get_board", "submit_move"], "turns": 1},
        {"tools": ["submit_move"], "turns": 1},
    ]
    assert row(body, L)["tool_sequences"] == [{"tools": ["submit_move"], "turns": 2}]


def test_the_head_to_head_matrix_counts_each_agents_results_against_each_other(
    api: AppClient,
) -> None:
    play(api, G, L)
    play(api, L, G)
    play(api, L, G)
    ids = agent_ids(api)

    cells = results(api)["head_to_head"]

    assert sorted(
        (c["agent_id"], c["opponent_id"], c["wins"], c["draws"], c["losses"]) for c in cells
    ) == sorted([(ids[G], ids[L], 1, 0, 2), (ids[L], ids[G], 2, 0, 1)])


def test_every_finished_game_evaluated_leaves_none_awaiting(played: dict[str, Any]) -> None:
    assert played["games_awaiting_evaluation"] == 0


def test_a_finished_game_without_an_evaluation_set_is_awaiting_evaluation(
    database: Database,
) -> None:
    # Without a Referee the worker plays Games but evaluates none.
    with app_client(database, FakeModelClient(submit_move(m) for m in FOOLS_MATE)) as no_referee:
        seed_slice_one(database)
        game = no_referee.post(
            "/api/games",
            json={
                "experiment_id": str(EXPERIMENT_ID),
                "white_agent_id": agent_ids(no_referee)[G],
                "black_agent_id": agent_ids(no_referee)[L],
            },
        ).json()
        wait_until_over(no_referee, game["id"])

        body = results(no_referee)

    assert body["games_awaiting_evaluation"] == 1
    assert row(body, L)["wins"] == 1
    assert row(body, L)["accuracy"] is None


def test_an_experiment_without_finished_games_rates_everyone_1500(api: AppClient) -> None:
    body = results(api)

    for leader in body["leaderboard"]:
        assert (leader["games"], leader["rating"]["rating"]) == (0, pytest.approx(1500))
        assert leader["accuracy"] is None
        assert leader["tool_calls_per_turn"] is None
    assert body["head_to_head"] == []


def test_results_of_an_unknown_experiment_are_404(api: AppClient) -> None:
    response = api.get("/api/experiments/00000000-0000-4000-8000-0000000000ff/results")

    assert (response.status_code, response.json()["code"]) == (404, "no_such_experiment")
