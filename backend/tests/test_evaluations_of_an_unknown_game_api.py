"""Evaluations of an unknown Game answer 404 without reading a Game's Turns (#164, audit API-4).

Whether the Game exists is a light query; the full Game read model (every Turn with its trace) is
read only to evaluate a Game that is there. Observed through the Game repository: the routes get a
mock that records its calls and passes each on to the real PostgreSQL repository
(``app.dependency_overrides``, #150).
"""

from collections.abc import Iterator
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient

from app_client import UNKNOWN_ID, app_client
from fakes import FakeReferee
from kingsturn.adapters.http.dependencies import game_repository
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import SqlGameRepository


@pytest.fixture
def games(database: Database) -> Mock:
    return Mock(wraps=SqlGameRepository(database))


@pytest.fixture
def api(database: Database, games: Mock) -> Iterator[TestClient]:
    client = app_client(database, referee=FakeReferee({}))
    client.fastapi.dependency_overrides[game_repository] = lambda: games
    with client:
        yield client


@pytest.mark.parametrize("method", ["get", "post"])
def test_evaluations_of_an_unknown_game_answer_404_without_reading_its_turns(
    api: TestClient, games: Mock, method: str
) -> None:
    response = api.request(method.upper(), f"/api/games/{UNKNOWN_ID}/evaluations")

    assert response.status_code == 404, response.text
    assert response.json()["code"] == "no_such_game"
    assert games.method_calls, "the route never asked the Game repository"
    games.read_game.assert_not_called()
