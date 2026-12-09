"""The test support builder of the app (``app_client.py``, #162).

Every API test builds its app through ``app_client``, which wires a poll counter into the Game
worker, so a test can wait on the worker's real polls instead of the clock.
"""

from app_client import app_client, start_game
from fakes import FakeModelClient, submit_move
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import seed_slice_one
from known_games import FOOLS_MATE


def test_an_app_client_counts_the_polls_of_its_game_worker(database: Database) -> None:
    with app_client(database, FakeModelClient()) as api:
        assert api.polls.wait_for_more(2), "the worker's polls were not counted"


def test_start_game_returns_the_game_once_the_worker_has_played_it(database: Database) -> None:
    seed_slice_one(database)
    model = FakeModelClient(submit_move(move) for move in FOOLS_MATE)

    with app_client(database, model) as api:
        game = start_game(api)

    assert (game["status"], game["result"]) == ("finished", "0-1")
    assert [turn["move_san"] for turn in game["turns"]] == FOOLS_MATE
