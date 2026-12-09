"""The list endpoints page with ``limit`` and a cursor (#166, ADR-0031).

``GET /api/experiments``, ``GET /api/harness-versions`` and ``GET /api/games/{id}/evaluations``
take an optional ``limit``. A page that has more after it says where the next one is in a
``Link: <...>; rel="next"`` header (RFC 8288), whose URL carries the opaque ``cursor``. Without
``limit`` the whole list is served, as before (the golden ``GET /api/experiments`` test and the
screens' tests hold that).
"""

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app_client import HARNESS_DRAFT_FIELDS, AppClient, app_client, start_game
from fakes import FakeModelClient, FakeReferee, submit_move
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import seed_slice_one
from known_games import FOOLS_MATE, FOOLS_MATE_LINES

MAX_PAGES = 20
"""A bound only: a cursor that never ends would otherwise loop forever."""


@pytest.fixture
def api(database: Database) -> Iterator[TestClient]:
    seed_slice_one(database)
    with app_client(database) as client:
        yield client


def every_page(api: TestClient, url: str, limit: int) -> list[list[dict[str, Any]]]:
    """Each page of ``url``, following the ``next`` links from the first page."""
    pages: list[list[dict[str, Any]]] = []
    next_url: str | None = f"{url}?limit={limit}"
    while next_url is not None:
        assert len(pages) < MAX_PAGES, "the pages never end"
        response = api.get(next_url)
        assert response.status_code == 200, response.text
        pages.append(response.json())
        next_url = response.links.get("next", {}).get("url")
    return pages


def ids(items: list[dict[str, Any]]) -> list[str]:
    return [item["id"] for item in items]


def test_paging_the_experiments_serves_each_one_once_in_order(api: TestClient) -> None:
    whole = api.get("/api/experiments").json()

    pages = every_page(api, "/api/experiments", limit=1)

    assert [len(page) for page in pages] == [1] * len(whole)
    assert [i for page in pages for i in ids(page)] == ids(whole)


def test_a_cursor_from_no_page_of_the_list_is_refused(api: TestClient) -> None:
    response = api.get("/api/experiments?limit=1&cursor=00000000-0000-4000-8000-000000000999")

    assert response.status_code == 422, response.text
    assert response.json()["code"] == "invalid_cursor"


def new_version_from(api: TestClient, version: dict[str, Any], name: str) -> None:
    draft = {field: version[field] for field in HARNESS_DRAFT_FIELDS}
    response = api.post(
        "/api/harness-versions",
        json={**draft, "name": name, "based_on_id": version["id"], "change_note": "For paging."},
    )
    assert response.status_code == 201, response.text


def test_paging_the_harness_versions_serves_each_one_once_in_order(api: TestClient) -> None:
    new_version_from(api, api.get("/api/harness-versions").json()[0], "native-bare-v3")
    whole = api.get("/api/harness-versions").json()

    pages = every_page(api, "/api/harness-versions", limit=2)

    assert [len(page) for page in pages] == [2, 1]
    assert [i for page in pages for i in ids(page)] == ids(whole)


@pytest.fixture
def referee_api(database: Database) -> Iterator[AppClient]:
    """The app with a Model that plays Fool's Mate and a scripted Referee for it."""
    seed_slice_one(database)
    with app_client(
        database,
        FakeModelClient(submit_move(move) for move in FOOLS_MATE),
        referee=FakeReferee(FOOLS_MATE_LINES),
    ) as client:
        yield client


def three_evaluation_sets(api: AppClient) -> str:
    """A finished Game with the worker's Evaluation set and two more; return the Game's id."""
    game_id: str = start_game(api)["id"]
    url = f"/api/games/{game_id}/evaluations"
    while not api.get(url).json():
        assert api.polls.wait_for_more(1), "the worker stopped polling before it evaluated"
    for nodes in (2_000, 3_000):
        assert api.post(url, json={"nodes": nodes}).status_code == 201
    return game_id


def test_paging_a_games_evaluation_sets_serves_each_one_once_in_order(
    referee_api: AppClient,
) -> None:
    url = f"/api/games/{three_evaluation_sets(referee_api)}/evaluations"
    whole = referee_api.get(url).json()

    pages = every_page(referee_api, url, limit=2)

    assert [len(page) for page in pages] == [2, 1]
    assert [i for page in pages for i in ids(page)] == ids(whole)
