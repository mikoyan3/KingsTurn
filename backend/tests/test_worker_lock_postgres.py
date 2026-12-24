"""The worker lock as PostgreSQL keeps it (#35, ADR-0034): one holder, freed when it is gone."""

import threading
from collections.abc import Iterator

import pytest
from sqlalchemy import event, text

from app_client import app_client
from fakes import FakeModelClient
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.worker_lock import SqlWorkerLock

BACKEND_EXIT_TIMEOUT_MS = 5000
"""How long PostgreSQL waits for a killed backend to be gone, and with it its lock."""
SLOW_LOCK_SECONDS = 0.3
"""How long the lock is made to take in a test that stops the worker meanwhile."""
LOCK_TIMEOUT_SECONDS = 10
"""How long that test waits for a step of the worker that must come."""


@pytest.fixture
def first(database: Database) -> Iterator[SqlWorkerLock]:
    lock = SqlWorkerLock(database)
    yield lock
    lock.release()


@pytest.fixture
def second(database: Database) -> Iterator[SqlWorkerLock]:
    lock = SqlWorkerLock(database)
    yield lock
    lock.release()


def _kill_the_holders_connection(database: Database) -> None:
    with database.engine.begin() as connection:
        killed = connection.execute(
            text(
                "SELECT pg_terminate_backend(pid, :timeout_ms) FROM pg_locks "
                "WHERE locktype = 'advisory' "
                "AND database = (SELECT oid FROM pg_database WHERE datname = current_database())"
            ),
            {"timeout_ms": BACKEND_EXIT_TIMEOUT_MS},
        ).all()
    assert len(killed) == 1


def test_only_one_worker_holds_the_lock(first: SqlWorkerLock, second: SqlWorkerLock) -> None:
    assert first.hold()
    assert not second.hold()


def test_the_holder_keeps_the_lock_when_it_asks_again(
    first: SqlWorkerLock, second: SqlWorkerLock
) -> None:
    assert first.hold()

    assert first.hold()
    assert not second.hold()


def test_a_released_lock_can_be_taken(first: SqlWorkerLock, second: SqlWorkerLock) -> None:
    assert first.hold()
    first.release()

    assert second.hold()
    assert not first.hold()


def test_a_holder_whose_connection_died_is_told_once_and_can_take_it_again(
    database: Database, first: SqlWorkerLock
) -> None:
    assert first.hold()
    _kill_the_holders_connection(database)

    assert not first.hold()
    assert first.hold()


def test_a_dead_holder_does_not_block_the_next_worker(
    database: Database, first: SqlWorkerLock, second: SqlWorkerLock
) -> None:
    assert first.hold()
    _kill_the_holders_connection(database)

    assert second.hold()
    assert not first.hold()


def test_asking_for_a_taken_lock_again_and_again_leaks_no_connection(
    database: Database, first: SqlWorkerLock, second: SqlWorkerLock
) -> None:
    assert first.hold()

    for _ in range(30):  # more than the connection pool holds
        assert not second.hold()


def test_an_app_that_closes_while_its_worker_takes_the_lock_leaves_it_free(
    database: Database, first: SqlWorkerLock
) -> None:
    taking, app_closed, taken = threading.Event(), threading.Event(), threading.Event()

    @event.listens_for(database.engine, "before_cursor_execute")
    def take_the_lock_slowly(*args: object) -> None:
        if "pg_try_advisory_lock" in str(args[2]) and not taking.is_set():
            taking.set()
            app_closed.wait(SLOW_LOCK_SECONDS)

    @event.listens_for(database.engine, "after_cursor_execute")
    def the_lock_is_taken(*args: object) -> None:
        if "pg_try_advisory_lock" in str(args[2]):
            taken.set()

    with app_client(database, FakeModelClient()):
        assert taking.wait(LOCK_TIMEOUT_SECONDS)
    app_closed.set()
    assert taken.wait(LOCK_TIMEOUT_SECONDS)

    assert first.hold()
