"""When Azure should start a Game runner job: the ``game_runner_demand`` view (#35, ADR-0034).

The Container Apps Job's scaler runs ``SELECT wanted FROM game_runner_demand`` at every poll and
starts an execution when it answers 1 and none is running.
"""

from datetime import timedelta
from uuid import UUID

import pytest
from sqlalchemy import text

from clocks import now
from game_seats import START, Seats, postgres_seats, queue_one
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import SqlGameQueue, SqlGameRepository
from kingsturn.domain.games import AbortedEnding


class RunnerDemand:
    """The stored Games and queue controls, and what the scaler reads from them."""

    def __init__(self, database: Database, seats: Seats) -> None:
        self._database = database
        self._seats = seats
        self.games = SqlGameRepository(database)
        self.queue = SqlGameQueue(database)

    def add_queued_game(self) -> UUID:
        return queue_one(
            self.games,
            experiment_id=self._seats.experiment_id,
            white=self._seats.white,
            black=self._seats.black,
            start_fen=START,
            queued_at=now(),
        )

    def add_running_game(self) -> UUID:
        self.add_queued_game()
        claimed = self.games.claim_next_queued(claimed_at=now())
        assert claimed is not None
        return claimed.game_id

    def wanted(self) -> int:
        with self._database.engine.connect() as connection:
            return int(
                connection.execute(text("SELECT wanted FROM game_runner_demand")).scalar_one()
            )


@pytest.fixture
def demand(database: Database) -> RunnerDemand:
    return RunnerDemand(database, postgres_seats(database))


def test_no_runner_is_wanted_for_an_empty_queue(demand: RunnerDemand) -> None:
    assert demand.wanted() == 0


def test_one_runner_is_wanted_however_many_games_are_queued(demand: RunnerDemand) -> None:
    demand.add_queued_game()
    demand.add_queued_game()

    assert demand.wanted() == 1


def test_no_runner_is_wanted_once_every_game_is_over(demand: RunnerDemand) -> None:
    game_id = demand.add_running_game()
    demand.games.close_game(game_id, AbortedEnding(), pgn="*", finished_at=now())

    assert demand.wanted() == 0


def test_a_running_game_wants_a_runner_even_while_the_queue_is_stopped(
    demand: RunnerDemand,
) -> None:
    # So that an orphan is swept.
    demand.add_running_game()
    demand.queue.stop_after_current()

    assert demand.wanted() == 1


def test_a_stopped_queue_wants_no_runner_until_it_is_resumed(demand: RunnerDemand) -> None:
    demand.add_queued_game()
    demand.queue.stop_after_current()
    assert demand.wanted() == 0

    demand.queue.resume()
    assert demand.wanted() == 1


def test_a_paused_runner_is_not_wanted_until_the_pause_ends(demand: RunnerDemand) -> None:
    demand.add_queued_game()

    demand.queue.pause_runner(now() + timedelta(minutes=10))
    assert demand.wanted() == 0

    demand.queue.pause_runner(now() - timedelta(minutes=1))
    assert demand.wanted() == 1


def test_resuming_the_queue_ends_the_pause(demand: RunnerDemand) -> None:
    demand.add_queued_game()
    demand.queue.pause_runner(now() + timedelta(minutes=10))

    demand.queue.resume()

    assert demand.wanted() == 1


def test_pausing_the_runner_does_not_undo_a_stop_request(demand: RunnerDemand) -> None:
    demand.queue.stop_after_current()

    demand.queue.pause_runner(now() + timedelta(minutes=10))

    assert demand.queue.stop_requested()


def test_pausing_the_runner_does_not_stop_the_queue(demand: RunnerDemand) -> None:
    demand.queue.pause_runner(now() + timedelta(minutes=10))

    assert not demand.queue.stop_requested()
