"""``play_recorded_game`` when storing the Game fails (#54), or the session fails to close (#58).

Errors while a Turn is played are recorded on that Turn (``test_games_api.py``). An error while
storing cannot be trusted to be recorded the same way, so the lifecycle marks the Game aborted as
best it can and the error propagates. These tests run on the in-memory Game repository (#97).

Every Game here is queued and claimed first, the only way a Game starts (ADR-0019, #104).
"""

import asyncio
from collections.abc import AsyncIterator, Callable, Sequence
from contextlib import asynccontextmanager
from dataclasses import replace
from uuid import UUID

import pytest

from clocks import now
from fakes import FakeModelClient, Reply, submit_move
from game_seats import START, in_memory_seats, queue_one
from in_memory_games import InMemoryGameRepository
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.application.game_lifecycle import GameLifecycle
from kingsturn.application.game_read_model import TurnInProgressReadModel
from kingsturn.application.game_runner import play_recorded_game
from kingsturn.application.ports.games import ClaimedGame
from kingsturn.application.ports.model_client import ModelRequest
from kingsturn.application.ports.tools import ToolServer, ToolSession, TurnTools
from kingsturn.domain.harness import Agent
from kingsturn.domain.turns import TurnRecord


class StorageFailedError(Exception):
    pass


class FailingTurnStorage(InMemoryGameRepository):
    """Stores Games normally but fails to store any Turn."""

    def add_turn(self, game_id: UUID, turn: TurnRecord) -> None:
        raise StorageFailedError("database went away")


class FailingProgressStorage(InMemoryGameRepository):
    """Stores Games and Turns normally but fails to save any Turn in progress."""

    def save_turn_in_progress(self, game_id: UUID, turn: TurnRecord) -> None:
        raise StorageFailedError("database went away")


def queue_and_claim(games: InMemoryGameRepository, white: Agent | None = None) -> ClaimedGame:
    """Queue the v1 Game (with ``white``, if given) and claim it, as the worker does."""
    seats = in_memory_seats()
    queue_one(
        games,
        experiment_id=seats.experiment_id,
        white=white or seats.white,
        black=seats.black,
        start_fen=START,
        queued_at=now(),
    )
    claimed = GameLifecycle(games, now).claim_next()
    assert claimed is not None
    return claimed


def play(
    claimed: ClaimedGame,
    games: InMemoryGameRepository,
    *,
    model_client: FakeModelClient,
    tool_server: ToolServer,
) -> bool:
    return asyncio.run(
        play_recorded_game(
            claimed,
            model_client=model_client,
            tool_server=tool_server,
            lifecycle=GameLifecycle(games, now),
        )
    )


def test_a_storage_failure_aborts_the_game_and_propagates(
    caplog: pytest.LogCaptureFixture,
) -> None:
    games = FailingTurnStorage()
    claimed = queue_and_claim(games)

    with pytest.raises(StorageFailedError):
        play(
            claimed,
            games,
            model_client=FakeModelClient([submit_move("e4")]),
            tool_server=McpToolServer(),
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

    @property
    def tool_names(self) -> tuple[str, ...]:
        return self._inner.tool_names

    @asynccontextmanager
    async def open(self, tools: TurnTools, names: Sequence[str]) -> AsyncIterator[ToolSession]:
        async with self._inner.open(tools, names) as session:
            yield session
        raise RuntimeError("session close failed")


def test_a_session_close_error_after_an_accepted_move_keeps_the_move() -> None:
    games = InMemoryGameRepository()
    claimed = queue_and_claim(games)

    played = play(
        claimed,
        games,
        model_client=FakeModelClient(submit_move(m) for m in ["f3", "e5", "g4", "Qh4#"]),
        tool_server=FailsOnClose(),
    )

    game = games.read_game(claimed.game_id)
    assert game is not None
    assert played is True
    assert (game.status, game.result) == ("finished", "0-1")
    assert [turn.outcome for turn in game.turns] == ["move"] * 4
    assert [turn.move_san for turn in game.turns] == ["f3", "e5", "g4", "Qh4#"]
    for turn in game.turns:
        [event] = turn.infrastructure_events
        assert event.kind == "internal_error"
        assert event.message == "RuntimeError: session close failed"


def test_a_turn_message_template_that_cannot_be_rendered_aborts_the_game_with_previews_reason() -> (
    None
):
    # Rendering happens in the Game runner, before play_turn. The Harness version is changed in
    # memory, for this Game only (ADR-0006): the stored Harness version is left as it is. The
    # reason is the one preview refuses the same template with (test_harness_versions_api.py).
    seeded = in_memory_seats()
    broken_white = replace(
        seeded.white,
        harness=replace(seeded.white.harness, turn_message_template="Play {fen[x]}."),
    )
    games = InMemoryGameRepository()
    claimed = queue_and_claim(games, white=broken_white)
    model = FakeModelClient()

    play(claimed, games, model_client=model, tool_server=McpToolServer())

    game = games.read_game(claimed.game_id)
    assert game is not None
    assert game.status == "aborted"
    [turn] = game.turns
    assert (turn.outcome, turn.turn_message) == ("aborted", "")
    [event] = turn.infrastructure_events
    assert (event.kind, event.message) == (
        "internal_error",
        (
            "TurnMessageTemplateError: The Turn message template cannot be rendered: "
            "string indices must be integers, not 'str'"
        ),
    )
    assert model.requests == []


def test_while_a_turn_is_played_the_game_reads_with_its_tool_calls_so_far() -> None:
    # The fake Model looks at the stored Game just before it answers (#123): what a reader of
    # ``GET /api/games/{id}`` would see at that moment.
    games = InMemoryGameRepository()
    claimed = queue_and_claim(games)
    seen: list[TurnInProgressReadModel | None] = []

    def looking(reply: Reply) -> Callable[[ModelRequest], Reply]:
        def answer(request: ModelRequest) -> Reply:
            game = games.read_game(claimed.game_id)
            assert game is not None
            seen.append(game.turn_in_progress)
            return reply

        return answer

    play(
        claimed,
        games,
        model_client=FakeModelClient(
            looking(submit_move(m)) for m in ["e5", "f3", "e5", "g4", "Qh4#"]
        ),
        tool_server=McpToolServer(),
    )

    at_start, after_illegal_attempt, at_blacks_turn = seen[:3]
    assert at_start is None
    assert after_illegal_attempt is not None
    assert (after_illegal_attempt.ply, after_illegal_attempt.color) == (1, "white")
    assert after_illegal_attempt.model_call_count == 1
    assert [
        (c.name, c.arguments, c.validity, c.illegal_move_kind)
        for c in after_illegal_attempt.tool_calls
    ] == [("submit_move", '{"move": "e5"}', "illegal_move", "piece_cannot_move_there")]
    assert at_blacks_turn is None
    game = games.read_game(claimed.game_id)
    assert game is not None
    assert (game.status, game.turn_in_progress) == ("finished", None)


def test_a_failure_to_save_the_turn_in_progress_does_not_change_how_the_game_is_played(
    caplog: pytest.LogCaptureFixture,
) -> None:
    games = FailingProgressStorage()
    claimed = queue_and_claim(games)

    played = play(
        claimed,
        games,
        model_client=FakeModelClient(submit_move(m) for m in ["f3", "e5", "g4", "Qh4#"]),
        tool_server=McpToolServer(),
    )

    game = games.read_game(claimed.game_id)
    assert game is not None
    assert played is True
    assert (game.status, game.result) == ("finished", "0-1")
    assert all(turn.infrastructure_events == () for turn in game.turns)
    assert "Could not save the Turn in progress" in caplog.text
