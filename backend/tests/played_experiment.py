"""The seeded v1 Experiment with three known Games, played and evaluated (#31, #34).

The worker plays the Games with the fake Model against real PostgreSQL, and evaluates them with the
scripted fake Referee (``known_games.FOOLS_MATE_LINES``), so no Stockfish is needed:

- g1: G (gpt-4.1-mini) White, L (Llama) Black, Fool's mate: L wins.
- g2: L White, G Black, Fool's mate again, but G first tries the illegal ``e4``: G wins.
- g3: L White plays ``f3``, then G tries ``e4`` three times and forfeits: L wins.
"""

import time

from app_client import AppClient, app_client, wait_until_over
from fakes import FakeModelClient, FakeReferee, submit_move
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import EXPERIMENT_ID, seed_slice_one
from known_games import FOOLS_MATE_LINES

G, L = "gpt-4.1-mini", "Llama-3.3-70B-Instruct"
"""The Models of the Experiment's two Agents."""
_ILLEGAL = "e4"  # a Black pawn on e7 cannot reach e4
_THREE_GAMES = [
    *("f3", "e5", "g4", "Qh4#"),  # g1
    *("f3", _ILLEGAL, "e5", "g4", "Qh4#"),  # g2
    *("f3", _ILLEGAL, _ILLEGAL, _ILLEGAL),  # g3
]
EVALUATION_TIMEOUT_SECONDS = 10


def three_games_client(database: Database) -> AppClient:
    """The app on the seeded Experiment, its fake Model scripted for the three Games."""
    seed_slice_one(database)
    return app_client(
        database,
        FakeModelClient(submit_move(move) for move in _THREE_GAMES),
        referee=FakeReferee(FOOLS_MATE_LINES),
    )


def play_three_games(api: AppClient) -> list[str]:
    """Play and evaluate g1, g2 and g3; return their ids."""
    return [play(api, G, L), play(api, L, G), play(api, L, G)]


def agent_ids(api: AppClient) -> dict[str, str]:
    """The Experiment's Agents by Model."""
    experiment = api.get(f"/api/experiments/{EXPERIMENT_ID}").json()
    return {agent["model"]: agent["id"] for agent in experiment["agents"]}


def play_unevaluated(api: AppClient, white: str, black: str) -> str:
    """Queue one Game and wait until it is over; return its id."""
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
    return game_id


def wait_until_evaluated(api: AppClient, game_id: str) -> None:
    """Wait until the worker has stored the Game's Evaluation set."""
    deadline = time.monotonic() + EVALUATION_TIMEOUT_SECONDS
    while not api.get(f"/api/games/{game_id}/evaluations").json():
        assert api.polls.wait_for_more(1), "the worker stopped polling"
        assert time.monotonic() < deadline, "the Game was never evaluated"


def play(api: AppClient, white: str, black: str) -> str:
    """Queue one Game, wait until it is over and its Evaluation set is stored; return its id."""
    game_id = play_unevaluated(api, white, black)
    wait_until_evaluated(api, game_id)
    return game_id
