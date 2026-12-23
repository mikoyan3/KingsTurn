"""The seeded v1 Experiment with known Games, played and evaluated (#31, #34).

The worker plays the Games with the fake Model against real PostgreSQL, and evaluates them with the
scripted fake Referee (``known_games.FOOLS_MATE_LINES``), so no Stockfish is needed. The three
Games of ``play_three_games`` are:

- g1: GPT (gpt-4.1-mini) White, Llama Black, Fool's mate: Llama wins.
- g2: Llama White, GPT Black, Fool's mate again, but GPT first tries the illegal ``e4``: GPT wins.
- g3: Llama White plays ``f3``, then GPT tries ``e4`` three times and forfeits: Llama wins.
"""

from app_client import (
    AppClient,
    app_client,
    game_between,
    wait_until_evaluated,
    wait_until_over,
)
from fakes import FakeModelClient, FakeReferee, submit_move
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import EXPERIMENT_ID, seed_slice_one
from known_games import FOOLS_MATE, FOOLS_MATE_LINES

GPT, LLAMA = "gpt-4.1-mini", "Llama-3.3-70B-Instruct"
"""The Models of the Experiment's two Agents."""
_ILLEGAL = "e4"  # a Black pawn on e7 cannot reach e4
_THREE_GAMES = [
    *("f3", "e5", "g4", "Qh4#"),  # g1
    *("f3", _ILLEGAL, "e5", "g4", "Qh4#"),  # g2
    *("f3", _ILLEGAL, _ILLEGAL, _ILLEGAL),  # g3
]


def three_games_client(database: Database) -> AppClient:
    """The app on the seeded Experiment, its fake Model scripted for the three Games."""
    seed_slice_one(database)
    return app_client(
        database,
        FakeModelClient(submit_move(move) for move in _THREE_GAMES),
        referee=FakeReferee(FOOLS_MATE_LINES),
    )


def fools_mate_client(database: Database) -> AppClient:
    """The app on the seeded Experiment, its fake Model scripted for one Fool's mate and its fake
    Referee for judging it."""
    seed_slice_one(database)
    return app_client(
        database,
        FakeModelClient(submit_move(move) for move in FOOLS_MATE),
        referee=FakeReferee(FOOLS_MATE_LINES),
    )


def play_three_games(api: AppClient) -> list[str]:
    """Play and evaluate g1, g2 and g3; return their ids."""
    return [play(api, GPT, LLAMA), play(api, LLAMA, GPT), play(api, LLAMA, GPT)]


def agent_ids(api: AppClient) -> dict[str, str]:
    """The Experiment's Agents by Model."""
    experiment = api.get(f"/api/experiments/{EXPERIMENT_ID}").json()
    return {agent["model"]: agent["id"] for agent in experiment["agents"]}


def play_unevaluated(api: AppClient, white: str, black: str) -> str:
    """Queue one Game and wait until it is over; return its id."""
    ids = agent_ids(api)
    response = api.post("/api/games", json=game_between(ids[white], ids[black]))
    assert response.status_code == 201, response.text
    game_id: str = response.json()["id"]
    wait_until_over(api, game_id)
    return game_id


def play(api: AppClient, white: str, black: str) -> str:
    """Queue one Game, wait until it is over and its Evaluation set is stored; return its id."""
    game_id = play_unevaluated(api, white, black)
    wait_until_evaluated(api, game_id)
    return game_id
