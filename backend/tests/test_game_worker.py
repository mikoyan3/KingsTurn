"""The Game queue and the background worker (#66): claim once, play one at a time, stop cleanly.

The repository tests run against real PostgreSQL (the claim is a database operation); the worker
tests drive ``GameWorker`` directly with the fake Model, so nothing here sleeps or races.
"""

import asyncio
import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from uuid import UUID

import pytest

from fakes import FakeModelClient, submit_move
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import (
    SqlConfigurationRepository,
    SqlGameRepository,
)
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.application.game_worker import GameWorker
from kingsturn.application.ports.games import ClaimedGame
from kingsturn.application.ports.model_client import ModelRequest, ModelResponse
from kingsturn.domain.harness import Agent
from kingsturn.domain.turns import TurnRecord
from kingsturn.observability import bound_request_id

FOOLS_MATE = ["f3", "e5", "g4", "Qh4#"]
START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"


def now() -> datetime:
    return datetime.now(UTC)


class Seeded:
    """The seeded Experiment and its two Agents, with a way to queue Games between them."""

    def __init__(self, database: Database) -> None:
        seed_slice_one(database)
        configuration = SqlConfigurationRepository(database)
        [self.experiment] = configuration.list_experiments()
        white, black = (configuration.get_agent(a.id) for a in self.experiment.agents)
        assert white is not None
        assert black is not None
        self.white: Agent = white
        self.black: Agent = black
        self.games = SqlGameRepository(database)

    def queue(self) -> UUID:
        return self.games.queue_game(
            experiment_id=self.experiment.id,
            white=self.white,
            black=self.black,
            start_fen=START,
            queued_at=now(),
        )

    def worker(self, model: FakeModelClient, games: SqlGameRepository | None = None) -> GameWorker:
        return GameWorker(
            games or self.games,
            model_client=model,
            tool_server=McpToolServer(),
            now=now,
            request_context=bound_request_id,
            poll_interval_seconds=0.0,
        )

    def status_of(self, game_id: UUID) -> str:
        game = self.games.load_game(game_id)
        assert game is not None
        return game.status


@pytest.fixture
def seeded(database: Database) -> Seeded:
    return Seeded(database)


# --- the claim ----------------------------------------------------------------------------------


def test_a_queued_game_is_stored_as_queued_with_no_turns(seeded: Seeded) -> None:
    game_id = seeded.queue()

    game = seeded.games.load_game(game_id)

    assert game is not None
    assert (game.status, game.result, game.finished_at, game.turns) == ("queued", None, None, [])


def test_claiming_takes_the_oldest_queued_game_and_marks_it_running(seeded: Seeded) -> None:
    first, second = seeded.queue(), seeded.queue()

    claimed = seeded.games.claim_next_queued(claimed_at=now())

    assert isinstance(claimed, ClaimedGame)
    assert claimed.game_id == first
    assert (claimed.white.id, claimed.black.id) == (seeded.white.id, seeded.black.id)
    assert claimed.white.harness.name == "native-bare-v1"
    assert claimed.experiment_id == seeded.experiment.id
    assert claimed.start_fen == START
    assert (seeded.status_of(first), seeded.status_of(second)) == ("running", "queued")


def test_each_queued_game_is_claimed_exactly_once(seeded: Seeded) -> None:
    first, second = seeded.queue(), seeded.queue()

    claims = [seeded.games.claim_next_queued(claimed_at=now()) for _ in range(3)]

    assert [c.game_id if c else None for c in claims] == [first, second, None]


def test_workers_claiming_at_the_same_time_never_take_the_same_game(
    database: Database, seeded: Seeded
) -> None:
    queued = {seeded.queue() for _ in range(6)}

    def claim(_: int) -> UUID | None:
        claimed = SqlGameRepository(database).claim_next_queued(claimed_at=now())
        return claimed.game_id if claimed else None

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(claim, range(12)))

    taken = [game_id for game_id in results if game_id is not None]
    assert len(taken) == len(set(taken)) == 6
    assert set(taken) == queued


# --- the worker ---------------------------------------------------------------------------------


def test_run_once_with_nothing_queued_does_nothing(seeded: Seeded) -> None:
    assert asyncio.run(seeded.worker(FakeModelClient()).run_once()) is None


def test_two_queued_games_are_both_played_one_after_the_other(seeded: Seeded) -> None:
    first, second = seeded.queue(), seeded.queue()
    model = FakeModelClient(submit_move(m) for m in FOOLS_MATE * 2)
    worker = seeded.worker(model)

    async def drain() -> list[UUID | None]:
        return [await worker.run_once() for _ in range(3)]

    assert asyncio.run(drain()) == [first, second, None]
    for game_id in (first, second):
        game = seeded.games.load_game(game_id)
        assert game is not None
        assert (game.status, game.result) == ("finished", "0-1")
        assert [t.move_san for t in game.turns] == FOOLS_MATE
    assert model.remaining == 0


def test_each_game_is_played_under_its_own_request_id(
    seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    first, second = seeded.queue(), seeded.queue()
    worker = seeded.worker(FakeModelClient([RuntimeError("one"), RuntimeError("two")]))

    async def drain() -> None:
        await worker.run_once()
        await worker.run_once()

    with caplog.at_level(logging.ERROR):
        asyncio.run(drain())

    errors = [r for r in caplog.records if r.exc_info and r.name.startswith("kingsturn")]
    assert [getattr(r, "request_id", None) for r in errors] == [f"game-{first}", f"game-{second}"]


class StorageFailsOnce(SqlGameRepository):
    """Fails to store the first Turn it is given."""

    failed = False

    def add_turn(self, game_id: UUID, turn: TurnRecord) -> None:
        if not self.failed:
            self.failed = True
            raise ConnectionError("database went away")
        super().add_turn(game_id, turn)


def test_a_game_that_fails_does_not_stop_the_worker(
    database: Database, seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    broken, fine = seeded.queue(), seeded.queue()

    async def stop_when_idle(_: float) -> None:
        raise asyncio.CancelledError  # only reached once the queue is empty

    worker = GameWorker(
        StorageFailsOnce(database),
        model_client=FakeModelClient(submit_move(m) for m in ["e4", *FOOLS_MATE]),  # e4: lost
        tool_server=McpToolServer(),
        now=now,
        poll_interval_seconds=1.0,
        sleep=stop_when_idle,
    )

    with pytest.raises(asyncio.CancelledError):
        asyncio.run(worker.run_forever())

    assert (seeded.status_of(broken), seeded.status_of(fine)) == ("aborted", "finished")
    assert any(f"Game {broken}" in r.getMessage() for r in caplog.records)


class NeverAnswers(FakeModelClient):
    """Blocks on its first model call, signalling that the Game is under way."""

    def __init__(self) -> None:
        super().__init__()
        self.started = asyncio.Event()

    async def complete(self, request: ModelRequest) -> ModelResponse:
        self.started.set()
        await asyncio.Event().wait()
        raise AssertionError("unreachable")


def test_stopping_the_worker_mid_game_leaves_the_game_running(seeded: Seeded) -> None:
    game_id = seeded.queue()

    async def scenario() -> None:
        model = NeverAnswers()
        task = asyncio.create_task(seeded.worker(model).run_forever())
        await model.started.wait()
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

    asyncio.run(scenario())

    game = seeded.games.load_game(game_id)
    assert game is not None
    assert (game.status, game.finished_at) == ("running", None)
