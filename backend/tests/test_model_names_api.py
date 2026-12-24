"""Model display and short names through the HTTP API (#252, research design §33.6).

Each Lineup Model has a display name ("GPT-4.1 mini") and a short name ("GPT") kept with the Lineup.
``GET /api/models`` serves them, and so does every Agent reference that names the Model, so no
screen keeps a second list of names. A Model outside the Lineup has none: its fields are ``null``
and the screen shows its deployment name.
"""

from collections.abc import Iterator
from typing import Any

import pytest
from sqlalchemy import text

from app_client import AppClient, app_client
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import EXPERIMENT_ID
from played_experiment import GPT, LLAMA, play, three_games_client

NAMES = {
    GPT: {"model_display_name": "GPT-4.1 mini", "model_short_name": "GPT"},
    LLAMA: {"model_display_name": "Llama 3.3", "model_short_name": "Llama"},
}
NO_NAMES = {"model_display_name": None, "model_short_name": None}


def get(api: AppClient, path: str) -> Any:
    response = api.get(path)
    assert response.status_code == 200, response.text
    return response.json()


def names_of(reference: dict[str, Any]) -> dict[str, Any]:
    """The Model and its names, as an Agent reference gives them."""
    return {
        "model": reference["model"],
        "model_display_name": reference["model_display_name"],
        "model_short_name": reference["model_short_name"],
    }


def named(model: str) -> dict[str, Any]:
    return {"model": model, **NAMES[model]}


@pytest.fixture
def api(database: Database) -> Iterator[AppClient]:
    with three_games_client(database) as client:
        yield client


@pytest.fixture
def game_id(api: AppClient) -> str:
    """g1 of ``played_experiment.py``: GPT White, Llama Black."""
    return play(api, GPT, LLAMA)


def test_every_lineup_model_is_served_with_its_display_and_short_name() -> None:
    with app_client() as api:
        served = get(api, "/api/models")

    assert [(m["deployment"], m["display_name"], m["short_name"]) for m in served] == [
        ("gpt-4.1-mini", "GPT-4.1 mini", "GPT"),
        ("Llama-3.3-70B-Instruct", "Llama 3.3", "Llama"),
        ("gpt-oss-120b", "GPT-OSS 120B", "GPT-OSS"),
    ]


def test_an_experiments_agents_give_their_models_names(api: AppClient) -> None:
    [listed] = [e for e in get(api, "/api/experiments") if e["id"] == str(EXPERIMENT_ID)]
    opened = get(api, f"/api/experiments/{EXPERIMENT_ID}")

    for experiment in (listed, opened):
        assert [names_of(agent) for agent in experiment["agents"]] == [named(GPT), named(LLAMA)]


def test_a_games_players_give_their_models_names(api: AppClient, game_id: str) -> None:
    game = get(api, f"/api/games/{game_id}")

    assert names_of(game["white_agent"]) == named(GPT)
    assert names_of(game["black_agent"]) == named(LLAMA)


def test_the_listed_and_latest_games_give_their_agents_models_names(
    api: AppClient, game_id: str
) -> None:
    [listed] = get(api, f"/api/experiments/{EXPERIMENT_ID}/games")
    latest = get(api, "/api/games/latest")["game"]

    for game in (listed, latest):
        assert game["id"] == game_id
        assert names_of(game["white_agent"]) == named(GPT)
        assert names_of(game["black_agent"]) == named(LLAMA)


def test_the_leaderboards_agents_give_their_models_names(api: AppClient, game_id: str) -> None:
    results = get(api, f"/api/experiments/{EXPERIMENT_ID}/results")

    by_model = {row["agent"]["model"]: names_of(row["agent"]) for row in results["leaderboard"]}

    assert by_model == {GPT: named(GPT), LLAMA: named(LLAMA)}


def test_the_cost_by_agent_and_the_spend_by_model_give_the_models_names(
    api: AppClient, game_id: str
) -> None:
    cost = get(api, f"/api/experiments/{EXPERIMENT_ID}/cost")
    spending = get(api, "/api/spending")

    assert [names_of(row) for row in cost["agents"]] == [named(GPT), named(LLAMA)]
    assert {row["model"]: names_of(row) for row in spending["models"]} == {
        GPT: named(GPT),
        LLAMA: named(LLAMA),
    }


def test_a_model_outside_the_lineup_has_no_names(api: AppClient, database: Database) -> None:
    with database.engine.begin() as connection:
        connection.execute(
            text("UPDATE agents SET model = 'retired-model' WHERE model LIKE 'Llama%'")
        )

    opened = get(api, f"/api/experiments/{EXPERIMENT_ID}")

    assert names_of(opened["agents"][1]) == {"model": "retired-model", **NO_NAMES}
