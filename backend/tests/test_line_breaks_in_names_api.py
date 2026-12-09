"""A line break in a Harness version name never reaches a PGN header (#190).

A PGN header is one line, and an Agent's name, which carries its Harness version's name, is written
into two of them. New names with a line break are refused. One stored before that rule must still
give a readable PGN, so that Harness version is stored here through the repository.
"""

import io
from collections.abc import Iterator
from dataclasses import replace
from typing import Any
from uuid import uuid4

import chess.pgn
import pytest

from app_client import HARNESS_DRAFT_FIELDS, AppClient, app_client, wait_until_over
from fakes import FakeModelClient, submit_move
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import SqlConfigurationRepository
from kingsturn.adapters.persistence.seed import HARNESS_VERSION_ID, seed_slice_one
from known_games import FOOLS_MATE
from played_experiment import G, L


@pytest.fixture
def api(database: Database) -> Iterator[AppClient]:
    seed_slice_one(database)
    with app_client(database, FakeModelClient(submit_move(m) for m in FOOLS_MATE)) as client:
        yield client


def new_version(api: AppClient, name: str) -> Any:
    """The response to saving a copy of the seeded Harness version under ``name``."""
    seeded = api.get(f"/api/harness-versions/{HARNESS_VERSION_ID}").json()
    draft = {field: seeded[field] for field in HARNESS_DRAFT_FIELDS}
    return api.post(
        "/api/harness-versions",
        json={**draft, "name": name, "based_on_id": seeded["id"], "change_note": "Renamed."},
    )


@pytest.mark.parametrize("character", ["\n", "\r", "\t", "\x00", "\x85"])
def test_a_name_with_a_line_break_or_control_character_is_refused(
    api: AppClient, character: str
) -> None:
    response = new_version(api, f"steady{character}v1")

    assert (response.status_code, response.json()["code"]) == (422, "validation_failed")
    assert [error["loc"] for error in response.json()["errors"]] == [["body", "name"]]


def test_a_name_may_hold_any_printable_text(api: AppClient) -> None:
    response = new_version(api, 'Миран "steady" · v1 ★')

    assert response.status_code == 201, response.text


def test_a_game_of_an_agent_with_a_stored_line_break_gives_readable_pgn(
    api: AppClient, database: Database
) -> None:
    versions = SqlConfigurationRepository(database)
    seeded = versions.get_harness_version(HARNESS_VERSION_ID)
    assert seeded is not None
    old = replace(seeded.version, id=uuid4(), name='two\nlines "quoted"')
    versions.add_harness_version(replace(seeded, version=old))
    experiment = api.post(
        "/api/experiments",
        json={
            "name": "Old names",
            "agents": [{"model": m, "harness_version_id": str(old.id)} for m in (G, L)],
        },
    ).json()
    agents = {agent["model"]: agent["id"] for agent in experiment["agents"]}
    queued = api.post(
        "/api/games",
        json={
            "experiment_id": experiment["id"],
            "white_agent_id": agents[G],
            "black_agent_id": agents[L],
        },
    ).json()

    game = wait_until_over(api, queued["id"])

    assert (game["status"], game["result"]) == ("finished", "0-1")
    downloaded = api.get(f"/api/games/{game['id']}/pgn")
    assert downloaded.status_code == 200, downloaded.text
    for pgn in (game["pgn"], downloaded.text):
        record = chess.pgn.read_game(io.StringIO(pgn))
        assert record is not None
        assert record.headers["White"] == f"{G} · two lines 'quoted'"
