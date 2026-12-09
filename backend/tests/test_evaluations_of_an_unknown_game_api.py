"""Evaluations of an unknown Game answer 404 without reading a Game's Turns (#164, audit API-4).

Whether the Game exists is a light query; the full Game read model (every Turn with its trace) is
read only to evaluate a Game that is there. Observed through the Game repository: the routes get a
recording wrapper around the real PostgreSQL repository (``app.dependency_overrides``, #150).
"""

from collections.abc import Iterator
from typing import Any
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from fakes import FakeReferee
from kingsturn.adapters.http.dependencies import game_repository
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import SqlGameRepository
from kingsturn.composition import AppDependencies
from kingsturn.config import Settings
from kingsturn.main import create_app


class Recording:
    """Wraps a repository and records the name of every method called on it."""

    def __init__(self, inner: Any) -> None:
        self._inner = inner
        self.calls: list[str] = []

    def __getattr__(self, name: str) -> Any:
        attribute = getattr(self._inner, name)
        if not callable(attribute):
            return attribute

        def recorded(*args: Any, **kwargs: Any) -> Any:
            self.calls.append(name)
            return attribute(*args, **kwargs)

        return recorded


@pytest.fixture
def games(database: Database) -> Recording:
    return Recording(SqlGameRepository(database))


@pytest.fixture
def api(database: Database, games: Recording) -> Iterator[TestClient]:
    app: FastAPI = create_app(
        Settings(), AppDependencies(database=database, referee=FakeReferee({}))
    )
    app.dependency_overrides[game_repository] = lambda: games
    with TestClient(app) as client:
        yield client


@pytest.mark.parametrize("method", ["get", "post"])
def test_evaluations_of_an_unknown_game_answer_404_without_reading_its_turns(
    api: TestClient, games: Recording, method: str
) -> None:
    response = api.request(method.upper(), f"/api/games/{uuid4()}/evaluations")

    assert response.status_code == 404, response.text
    assert response.json()["code"] == "no_such_game"
    assert games.calls, "the route never asked the Game repository"
    assert "read_game" not in games.calls
