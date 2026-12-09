"""One Game worker at a time, whichever process hosts it, and the Game runner job's one Game (#35).

The stale-Game sweep and the Spending caps both assume there is one worker. The worker lock makes
that true across processes: the API's in-process worker, the Game runner job, an overlapping
revision. ``FakeWorkerLock`` stands for PostgreSQL's lock here; the real one is tested in
``test_worker_lock_postgres.py``.
"""

import asyncio
from collections.abc import Iterable
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import UUID

import pytest

from fakes import FakeModelClient, submit_move
from game_seats import START, in_memory_seats, queue_one
from in_memory_games import InMemoryGameRepository
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.application.game_worker import HELD_QUEUE_PAUSE, GameWorker
from kingsturn.application.ports.games import ExperimentReadModel
from kingsturn.application.spending_guard import SpendingGuard
from known_games import FOOLS_MATE

NOW = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)


class FakeWorkerLock:
    """Answers each ``hold`` from ``answers``, then keeps giving the last one."""

    def __init__(self, answers: Iterable[bool]) -> None:
        self._answers = list(answers)
        self.released = False

    def hold(self) -> bool:
        return self._answers.pop(0) if len(self._answers) > 1 else self._answers[0]

    def release(self) -> None:
        self.released = True


class OneExperiment:
    """A ``ConfigurationRepository`` holding the v1 Experiment, with the Spending cap given."""

    def __init__(self, cap: str) -> None:
        seats = in_memory_seats()
        self._experiment = ExperimentReadModel(
            seats.experiment_id, "v1", (seats.white, seats.black), spending_cap_usd=Decimal(cap)
        )

    def get_experiment(self, experiment_id: UUID) -> ExperimentReadModel | None:
        return self._experiment if experiment_id == self._experiment.id else None


class Scenario:
    """In-memory Games, and workers that play Fool's mate in each Game they claim."""

    def __init__(self) -> None:
        self.games = InMemoryGameRepository()

    def queue(self) -> UUID:
        seats = in_memory_seats()
        return queue_one(
            self.games,
            experiment_id=seats.experiment_id,
            white=seats.white,
            black=seats.black,
            start_fen=START,
            queued_at=NOW,
        )

    def orphan(self) -> UUID:
        """A Game a dead process left running. No other Game may be waiting when this is called."""
        game_id = self.queue()
        assert self.games.claim_next_queued(claimed_at=NOW) is not None
        return game_id

    def worker(self, lock: FakeWorkerLock, *, polls: int = 1, cap: str | None = None) -> GameWorker:
        """A worker that is cancelled once it has found nothing to do ``polls`` times."""
        idle = 0

        async def stop_when_idle(_: float) -> None:
            nonlocal idle
            idle += 1
            if idle == polls:
                raise asyncio.CancelledError

        guard = None
        if cap is not None:
            guard = SpendingGuard(
                self.games,
                self.games,
                OneExperiment(cap),  # type: ignore[arg-type]  # a partial fake of the port
                global_cap_usd=Decimal(60),
            )
        return GameWorker(
            self.games,
            model_client=FakeModelClient(submit_move(m) for m in FOOLS_MATE * 2),
            tool_server=McpToolServer(),
            now=lambda: NOW,
            sleep=stop_when_idle,
            queue=self.games,
            spending_guard=guard,
            lock=lock,
        )

    def statuses(self, *game_ids: UUID) -> list[str]:
        return [str(self.games.game_status(game_id)) for game_id in game_ids]


@pytest.fixture
def scenario() -> Scenario:
    return Scenario()


def run_until_idle(worker: GameWorker) -> None:
    with pytest.raises(asyncio.CancelledError):
        asyncio.run(worker.run_forever())


def test_a_worker_without_the_lock_neither_sweeps_nor_plays(scenario: Scenario) -> None:
    played_elsewhere = scenario.orphan()
    queued = scenario.queue()

    run_until_idle(scenario.worker(FakeWorkerLock([False]), polls=3))

    assert scenario.statuses(played_elsewhere, queued) == ["running", "queued"]


def test_a_worker_takes_over_once_the_lock_is_free(scenario: Scenario) -> None:
    orphan = scenario.orphan()
    queued = scenario.queue()

    run_until_idle(scenario.worker(FakeWorkerLock([False, True]), polls=2))

    assert scenario.statuses(orphan, queued) == ["aborted", "finished"]


def test_a_worker_that_lost_the_lock_sweeps_again_when_it_has_it_back(scenario: Scenario) -> None:
    lock = FakeWorkerLock([True, False, True])
    worker = scenario.worker(lock, polls=3)
    sweeps = 0
    running_games = scenario.games.running_games

    def counted() -> object:
        nonlocal sweeps
        sweeps += 1
        return running_games()

    scenario.games.running_games = counted  # type: ignore[method-assign,assignment]  # counts sweeps

    run_until_idle(worker)

    assert sweeps == 2


def test_a_stopped_worker_releases_the_lock(scenario: Scenario) -> None:
    lock = FakeWorkerLock([True])

    run_until_idle(scenario.worker(lock))

    assert lock.released


# --- the Game runner job: sweep, play one Game, stop --------------------------------------------


def test_the_runner_plays_one_game_and_leaves_the_next_queued(scenario: Scenario) -> None:
    first, second = scenario.queue(), scenario.queue()
    lock = FakeWorkerLock([True])

    assert asyncio.run(scenario.worker(lock).run_one_game()) == first

    assert scenario.statuses(first, second) == ["finished", "queued"]
    assert lock.released


def test_the_runner_sweeps_an_orphan_even_when_no_game_is_queued(scenario: Scenario) -> None:
    orphan = scenario.orphan()

    assert asyncio.run(scenario.worker(FakeWorkerLock([True])).run_one_game()) is None

    assert scenario.statuses(orphan) == ["aborted"]


def test_the_runner_does_nothing_while_another_worker_has_the_lock(scenario: Scenario) -> None:
    running = scenario.orphan()
    queued = scenario.queue()

    assert asyncio.run(scenario.worker(FakeWorkerLock([False])).run_one_game()) is None

    assert scenario.statuses(running, queued) == ["running", "queued"]


def test_a_queue_held_by_a_spending_cap_pauses_the_runner(scenario: Scenario) -> None:
    queued = scenario.queue()

    assert asyncio.run(scenario.worker(FakeWorkerLock([True]), cap="0.01").run_one_game()) is None

    assert scenario.statuses(queued) == ["queued"]
    assert timedelta(minutes=10) == HELD_QUEUE_PAUSE
    assert scenario.games.runner_paused_until == NOW + timedelta(minutes=10)


def test_a_queue_that_is_not_held_does_not_pause_the_runner(scenario: Scenario) -> None:
    scenario.queue()

    asyncio.run(scenario.worker(FakeWorkerLock([True]), cap="50").run_one_game())

    assert scenario.games.runner_paused_until is None
