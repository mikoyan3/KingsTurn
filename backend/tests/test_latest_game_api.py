"""The most recently finished Game over all Experiments (#214): what Home shows when none runs."""

from collections.abc import Iterator

import pytest

from app_client import AppClient, app_client, post_game, start_game, stop_after_current
from fakes import FakeModelClient, submit_move
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.application.ports.model_client import ProviderUnavailable
from known_games import FOOLS_MATE


@pytest.fixture
def fake() -> FakeModelClient:
    return FakeModelClient()


@pytest.fixture
def api(database: Database, fake: FakeModelClient) -> Iterator[AppClient]:
    seed_slice_one(database)
    with app_client(database, fake) as client:
        yield client


def test_without_a_finished_game_it_says_there_is_none(api: AppClient) -> None:
    stop_after_current(api)
    post_game(api)

    response = api.get("/api/games/latest")

    assert (response.status_code, response.json()) == (200, {"game": None})


@pytest.mark.parametrize(
    ("earlier_harness", "latest_harness"),
    [
        pytest.param("native-bare-v1", "native-bare-v2", id="from-the-newer-experiment"),
        pytest.param("native-bare-v2", "native-bare-v1", id="from-the-older-experiment"),
    ],
)
def test_the_latest_finished_game_comes_from_any_experiment(
    api: AppClient, fake: FakeModelClient, earlier_harness: str, latest_harness: str
) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE * 2))
    start_game(api, harness=earlier_harness)
    latest = start_game(api, white=1, black=0, harness=latest_harness)

    game = api.get("/api/games/latest").json()["game"]

    assert game["id"] == latest["id"]
    assert game["white_agent"]["name"] == f"Llama-3.3-70B-Instruct · {latest_harness}"
    assert (game["status"], game["result"], game["termination"]) == (
        "finished",
        "0-1",
        "checkmate",
    )


def test_an_aborted_game_is_not_a_result(api: AppClient, fake: FakeModelClient) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE), ProviderUnavailable("down"))
    finished = start_game(api)
    assert start_game(api)["status"] == "aborted"

    assert api.get("/api/games/latest").json()["game"]["id"] == finished["id"]
