"""``play_game`` when storing the Game itself fails (#54), or the tool session fails to close (#58).

Errors while a Turn is played are recorded on that Turn (``test_games_api.py``). An error while
storing cannot be trusted to be recorded the same way, so the runner marks the Game aborted as best
it can and lets the error propagate. These tests run on the in-memory Game repository (#97).
"""

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import replace
from datetime import UTC, datetime
from uuid import UUID

import pytest

from fakes import FakeModelClient, submit_move
from game_seats import in_memory_seats
from in_memory_games import InMemoryGameRepository
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.application.game_runner import play_game
from kingsturn.application.ports.tools import ToolSession
from kingsturn.application.turn_tools import TurnTools
from kingsturn.domain.games import GameSeats
from kingsturn.domain.turns import TurnRecord


class StorageFailedError(Exception):
    pass


class FailingTurnStorage(InMemoryGameRepository):
    """Stores Games normally but fails to store any Turn."""

    def add_turn(self, game_id: UUID, turn: TurnRecord) -> None:
        raise StorageFailedError("database went away")


def setup() -> GameSeats:
    seats = in_memory_seats()
    return GameSeats(experiment_id=seats.experiment_id, white=seats.white, black=seats.black)


def test_a_storage_failure_aborts_the_game_and_propagates(
    caplog: pytest.LogCaptureFixture,
) -> None:
    games = FailingTurnStorage()

    with pytest.raises(StorageFailedError):
        asyncio.run(
            play_game(
                setup(),
                model_client=FakeModelClient([submit_move("e4")]),
                tool_server=McpToolServer(),
                games=games,
                now=lambda: datetime.now(UTC),
            )
        )

    [game] = games.all_games()
    assert game.status == "aborted"
    assert game.result is None
    assert game.finished_at is not None
    assert any(isinstance(r.exc_info and r.exc_info[1], StorageFailedError) for r in caplog.records)


class FailsOnClose:
    """Serves the real Tools, but every session raises when it closes."""

    def __init__(self) -> None:
        self._inner = McpToolServer()

    @asynccontextmanager
    async def open(self, tools: TurnTools, tool_set: str) -> AsyncIterator[ToolSession]:
        async with self._inner.open(tools, tool_set) as session:
            yield session
        raise RuntimeError("session close failed")


def test_a_session_close_error_after_an_accepted_move_keeps_the_move() -> None:
    games = InMemoryGameRepository()

    game_id = asyncio.run(
        play_game(
            setup(),
            model_client=FakeModelClient(submit_move(m) for m in ["f3", "e5", "g4", "Qh4#"]),
            tool_server=FailsOnClose(),
            games=games,
            now=lambda: datetime.now(UTC),
        )
    )

    game = games.load_game(game_id)
    assert game is not None
    assert (game.status, game.result) == ("finished", "0-1")
    assert [turn.outcome for turn in game.turns] == ["move"] * 4
    assert [turn.move_san for turn in game.turns] == ["f3", "e5", "g4", "Qh4#"]
    for turn in game.turns:
        [event] = turn.infrastructure_events
        assert event.kind == "internal_error"
        assert event.message == "RuntimeError: session close failed"


def test_a_turn_message_template_that_cannot_be_rendered_aborts_the_game() -> None:
    # Rendering happens in the Game runner, before play_turn. The Harness version is changed in
    # memory, for this Game only (ADR-0006): the stored Harness version is left as it is.
    seeded = setup()
    broken_white = replace(
        seeded.white,
        harness=replace(seeded.white.harness, turn_message_template="Play {nonsense}."),
    )
    broken = replace(seeded, white=broken_white)
    model = FakeModelClient()
    games = InMemoryGameRepository()

    game_id = asyncio.run(
        play_game(
            broken,
            model_client=model,
            tool_server=McpToolServer(),
            games=games,
            now=lambda: datetime.now(UTC),
        )
    )

    game = games.load_game(game_id)
    assert game is not None
    assert game.status == "aborted"
    [turn] = game.turns
    assert (turn.outcome, turn.turn_message) == ("aborted", "")
    [event] = turn.infrastructure_events
    assert (event.kind, event.message) == ("internal_error", "KeyError: 'nonsense'")
    assert model.requests == []
