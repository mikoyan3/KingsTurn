"""The worker lock as PostgreSQL keeps it (#35, ADR-0034): one holder, freed when it is gone."""

from collections.abc import Iterator

import pytest
from sqlalchemy import text

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.worker_lock import SqlWorkerLock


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
                "SELECT pg_terminate_backend(pid, 5000) FROM pg_locks WHERE locktype = 'advisory' "
                "AND database = (SELECT oid FROM pg_database WHERE datname = current_database())"
            )
        ).all()
    assert len(killed) == 1


def test_only_one_worker_holds_the_lock(first: SqlWorkerLock, second: SqlWorkerLock) -> None:
    assert first.hold()
    assert not second.hold()
    assert first.hold(), "the holder keeps it when it asks again"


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
