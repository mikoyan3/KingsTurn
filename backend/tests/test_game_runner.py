"""``play_game`` when storing the Game itself fails (#54).

Errors while a Turn is played are recorded on that Turn (``test_games_api.py``). An error while
storing cannot be trusted to be recorded the same way, so the runner marks the Game aborted as best
it can and lets the error propagate.
"""

import asyncio
from datetime import UTC, datetime
from uuid import UUID

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from fakes import FakeModelClient, submit_move
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import (
    SqlConfigurationRepository,
    SqlGameRepository,
)
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.adapters.persistence.tables import GameRow
from kingsturn.application.game_runner import GameSetup, play_game
from kingsturn.domain.turns import TurnRecord


class StorageFailedError(Exception):
    pass


class FailingTurnStorage(SqlGameRepository):
    """Stores Games normally but fails to store any Turn."""

    def add_turn(self, game_id: UUID, turn: TurnRecord) -> None:
        raise StorageFailedError("database went away")


def setup(database: Database) -> GameSetup:
    seed_slice_one(database)
    configuration = SqlConfigurationRepository(database)
    [experiment] = configuration.list_experiments()
    white, black = (configuration.get_agent(agent.id) for agent in experiment.agents)
    assert white is not None
    assert black is not None
    return GameSetup(experiment_id=experiment.id, white=white, black=black)


def test_a_storage_failure_aborts_the_game_and_propagates(
    database: Database, caplog: pytest.LogCaptureFixture
) -> None:
    games = FailingTurnStorage(database)

    with pytest.raises(StorageFailedError):
        asyncio.run(
            play_game(
                setup(database),
                model_client=FakeModelClient([submit_move("e4")]),
                tool_server=McpToolServer(),
                games=games,
                now=lambda: datetime.now(UTC),
            )
        )

    with Session(database.engine) as session:
        [game] = session.scalars(select(GameRow)).all()
    assert game.status == "aborted"
    assert game.result is None
    assert game.finished_at is not None
    assert any(isinstance(r.exc_info and r.exc_info[1], StorageFailedError) for r in caplog.records)
