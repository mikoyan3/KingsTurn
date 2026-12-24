"""The background worker (#66): it plays one queued Game at a time and stops cleanly.

The tests drive ``GameWorker`` directly with the fake Model, the real in-process tool server and
the in-memory Game repository (#97), so nothing here needs a database, sleeps or races. The queue's
claim order and the port's refusals are in ``test_game_repository_contract.py``; the
PostgreSQL-only guarantees are in ``test_game_repository_postgres.py``; what the stale-Game sweep
stores is in ``test_sweep_aborts_orphaned_games.py`` and ``test_sweep_finishes_decided_games.py``.
"""

import asyncio
import logging
from decimal import Decimal
from uuid import UUID

import chess
import pytest

from fakes import FakeModelClient, FakeReferee, submit_move
from game_seats import START
from in_memory_configuration import InMemoryConfiguration
from in_memory_games import InMemoryGameRepository
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.application.game_worker import GameWorker
from kingsturn.application.ports.games import RunningGame
from kingsturn.application.ports.model_client import ModelRequest, ModelResponse
from kingsturn.application.spending_guard import SpendingGuard
from kingsturn.domain.games import GameSeats
from kingsturn.domain.move_quality import EngineLine
from kingsturn.domain.referee import RefereeSettings
from kingsturn.domain.turns import TurnRecord
from known_games import FOOLS_MATE, FOOLS_MATE_LINES
from seeded_worker import Seeded, Ticks, running_game_after_f3_e5, running_game_after_moves


async def cancel_when_idle(_: float) -> None:
    """A worker's ``sleep`` that ends ``run_forever``: reached only once nothing is queued."""
    raise asyncio.CancelledError


# --- the worker ----------------------------------------------------------------------------------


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
        game = seeded.games.read_game(game_id)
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


class StopsTheQueueOnItsFirstCall:
    """A Model that presses "Stop after current Game" while it answers its first call."""

    def __init__(self, games: InMemoryGameRepository, model: FakeModelClient) -> None:
        self._games = games
        self._model = model

    async def complete(self, request: ModelRequest) -> ModelResponse:
        if not self._model.requests:
            self._games.stop_after_current()
        return await self._model.complete(request)


def test_stop_after_current_finishes_the_running_game_and_leaves_the_rest_queued(
    seeded: Seeded,
) -> None:
    first, second = seeded.queue(), seeded.queue()
    model = FakeModelClient(submit_move(m) for m in FOOLS_MATE * 2)
    worker = seeded.worker(StopsTheQueueOnItsFirstCall(seeded.games, model))

    async def drain() -> list[UUID | None]:
        return [await worker.run_once() for _ in range(2)]

    assert asyncio.run(drain()) == [first, None]
    assert (seeded.status_of(first), seeded.status_of(second)) == ("finished", "queued")


def test_a_game_left_queued_by_a_stop_is_played_once_the_queue_is_resumed(seeded: Seeded) -> None:
    first, second = seeded.queue(), seeded.queue()
    model = FakeModelClient(submit_move(m) for m in FOOLS_MATE * 2)
    worker = seeded.worker(StopsTheQueueOnItsFirstCall(seeded.games, model))
    assert asyncio.run(worker.run_once()) == first
    assert asyncio.run(worker.run_once()) is None

    seeded.games.resume()

    assert asyncio.run(worker.run_once()) == second


class QueuedRightAfterTheCheck(InMemoryGameRepository):
    """A Game is queued just after the guard looked for the next one and found none."""

    def __init__(self, now: Ticks) -> None:
        super().__init__()
        self._now = now
        self.queued: UUID | None = None

    def next_queued(self) -> GameSeats | None:
        seats = super().next_queued()
        if self.queued is None:
            self.queued = Seeded(self._now, self).queue()
        return seats


def test_a_game_queued_after_the_spending_check_is_not_claimed_unchecked(now: Ticks) -> None:
    games = QueuedRightAfterTheCheck(now)
    guard = SpendingGuard(
        games,
        games,
        InMemoryConfiguration(spending_cap_usd=Decimal("4.00")),
        global_cap_usd=Decimal(60),
    )
    worker = GameWorker(
        games,
        model_client=FakeModelClient(),
        tool_server=McpToolServer(),
        now=now,
        poll_interval_seconds=0.0,
        queue=games,
        spending_guard=guard,
    )

    first, second = asyncio.run(worker.run_once()), asyncio.run(worker.run_once())

    # The guard saw no Game, so the worker claimed none; then it saw the Game, over its $4 cap.
    assert (first, second) == (None, None)
    assert games.queued is not None
    assert games.game_status(games.queued) == "queued"


def test_every_model_call_of_a_game_carries_its_seed(seeded: Seeded) -> None:
    [game_id] = seeded.games.queue_games(
        [GameSeats(seeded.experiment_id, seeded.white, seeded.black, START, seed=4242)],
        queued_at=seeded.now(),
    )
    model = FakeModelClient(submit_move(m) for m in FOOLS_MATE)

    assert asyncio.run(seeded.worker(model).run_once()) == game_id
    assert [request.seed for request in model.requests] == [4242] * len(FOOLS_MATE)


class StorageFailsOnce(InMemoryGameRepository):
    """Fails to store the first Turn it is given."""

    failed = False

    def add_turn(self, game_id: UUID, turn: TurnRecord) -> None:
        if not self.failed:
            self.failed = True
            raise ConnectionError("database went away")
        super().add_turn(game_id, turn)


def test_a_game_that_fails_does_not_stop_the_worker(
    caplog: pytest.LogCaptureFixture, now: Ticks
) -> None:
    seeded = Seeded(now, StorageFailsOnce())
    broken, fine = seeded.queue(), seeded.queue()

    worker = GameWorker(
        seeded.games,
        model_client=FakeModelClient(submit_move(m) for m in ["e4", *FOOLS_MATE]),  # e4: lost
        tool_server=McpToolServer(),
        now=seeded.now,
        poll_interval_seconds=1.0,
        sleep=cancel_when_idle,
    )

    with pytest.raises(asyncio.CancelledError):
        asyncio.run(worker.run_forever())

    assert (seeded.status_of(broken), seeded.status_of(fine)) == ("aborted", "finished")
    assert any(
        r.levelno >= logging.ERROR and f"Game {broken}" in r.getMessage() for r in caplog.records
    )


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

    game = seeded.games.read_game(game_id)
    assert game is not None
    assert (game.status, game.finished_at) == ("running", None)


# --- the stale-Game sweep, as the worker runs it (#68) -------------------------------------------


def test_the_worker_sweeps_before_it_claims_and_still_plays_queued_games(seeded: Seeded) -> None:
    orphan = running_game_after_f3_e5(seeded)
    queued = seeded.queue()

    worker = GameWorker(
        seeded.games,
        model_client=FakeModelClient(submit_move(m) for m in FOOLS_MATE),
        tool_server=McpToolServer(),
        now=seeded.now,
        poll_interval_seconds=1.0,
        sleep=cancel_when_idle,
    )

    with pytest.raises(asyncio.CancelledError):
        asyncio.run(worker.run_forever())

    assert (seeded.status_of(orphan), seeded.status_of(queued)) == ("aborted", "finished")


def test_a_failing_sweep_does_not_stop_the_worker(now: Ticks) -> None:
    class SweepFails(InMemoryGameRepository):
        def running_games(self) -> list[RunningGame]:
            raise ConnectionError("database went away")

    seeded = Seeded(now, SweepFails())
    queued = seeded.queue()
    worker = GameWorker(
        seeded.games,
        model_client=FakeModelClient(submit_move(m) for m in FOOLS_MATE),
        tool_server=McpToolServer(),
        now=seeded.now,
        sleep=cancel_when_idle,
    )

    with pytest.raises(asyncio.CancelledError):
        asyncio.run(worker.run_forever())

    assert seeded.status_of(queued) == "finished"


# --- the Referee (#125) --------------------------------------------------------------------------


class BrokenReferee:
    """A Referee whose Engine fails on every search."""

    engine = "Broken 0"

    async def analyse(
        self, board: chess.Board, settings: RefereeSettings
    ) -> tuple[EngineLine, ...]:
        raise RuntimeError("the engine process died")


def test_a_finished_game_is_evaluated_with_the_workers_referee_settings(seeded: Seeded) -> None:
    game_id = seeded.queue()
    referee = FakeReferee(FOOLS_MATE_LINES)
    settings = RefereeSettings(nodes=5_000, hash_mb=16)

    asyncio.run(
        seeded.worker(
            FakeModelClient(submit_move(m) for m in FOOLS_MATE), referee, settings
        ).run_once()
    )

    [evaluation] = seeded.games.evaluations(game_id)
    assert evaluation.settings == settings
    assert len(evaluation.moves) == 4


def test_a_failing_referee_leaves_the_game_finished_and_the_worker_going(
    seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    first, second = seeded.queue(), seeded.queue()
    worker = seeded.worker(FakeModelClient(submit_move(m) for m in FOOLS_MATE * 2), BrokenReferee())

    async def drain() -> list[UUID | None]:
        return [await worker.run_once() for _ in range(2)]

    with caplog.at_level(logging.ERROR, logger="kingsturn"):
        assert asyncio.run(drain()) == [first, second]

    assert seeded.status_of(first) == "finished"
    assert seeded.games.evaluations(first) == []
    assert any(
        f"Game {first} could not be evaluated" in record.getMessage() for record in caplog.records
    )


def test_a_game_the_sweep_finishes_is_evaluated_and_an_aborted_one_is_not(
    seeded: Seeded,
) -> None:
    mated = running_game_after_moves(seeded, FOOLS_MATE)
    unfinished = running_game_after_moves(seeded, ["e4"])
    worker = seeded.worker(FakeModelClient(), FakeReferee(FOOLS_MATE_LINES))

    asyncio.run(worker.sweep())

    [evaluation] = seeded.games.evaluations(mated)
    assert len(evaluation.moves) == 4
    assert seeded.status_of(unfinished) == "aborted"
    assert seeded.games.evaluations(unfinished) == []
