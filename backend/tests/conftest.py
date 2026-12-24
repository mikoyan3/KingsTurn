"""Shared fixtures: a real PostgreSQL database per test session, cleaned between tests, and the
worker and sweep tests' clock and seeded in-memory Games (``seeded_worker.py``).

The server comes from ``KINGSTURN_TEST_DATABASE_URL`` (CI: a service container; locally: the Compose
``db`` service, published on 127.0.0.1). Each session creates its own throwaway database on that
server, migrates it to head, and drops it at the end, so tests never touch development data.
"""

import os
import uuid
from collections.abc import Iterator

import pytest
from hypothesis import settings
from sqlalchemy import create_engine, make_url, text
from sqlalchemy.engine import URL

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.migrations import upgrade_to_head
from seeded_worker import Seeded, Ticks

# Property tests draw the same examples on every run, on a developer's machine as in CI, so a
# failure reproduces (TEST-5). The parent is named because Hypothesis picks another default when
# ``CI`` is set: its "ci" profile has no deadline and keeps no example database.
settings.register_profile(
    "repeatable", parent=settings.get_profile("ci"), derandomize=True, max_examples=200
)
settings.load_profile("repeatable")

# The Compose `db` service as published on the host; a worktree that moved it (POSTGRES_HOST_PORT)
# is followed without retyping the URL.
DEFAULT_LOCAL_SERVER = (
    "postgresql+psycopg://kingsturn:kingsturn-dev-only@127.0.0.1:"
    f"{os.environ.get('POSTGRES_HOST_PORT', '5432')}/kingsturn"
)


def _server_url() -> URL:
    configured = os.environ.get("KINGSTURN_TEST_DATABASE_URL")
    if configured is None and os.environ.get("CI"):
        pytest.fail("KINGSTURN_TEST_DATABASE_URL must be set in CI")
    return make_url(configured or DEFAULT_LOCAL_SERVER)


class DatabaseServer:
    """Creates and drops throwaway databases on the test PostgreSQL server."""

    def __init__(self, url: URL) -> None:
        self._admin = create_engine(url, isolation_level="AUTOCOMMIT")
        self._url = url
        self._created: list[str] = []

    def create(self) -> URL:
        name = f"kingsturn_test_{uuid.uuid4().hex[:12]}"
        with self._admin.connect() as connection:
            connection.execute(text(f'CREATE DATABASE "{name}"'))
        self._created.append(name)
        return self._url.set(database=name)

    def drop_all(self) -> None:
        with self._admin.connect() as connection:
            for name in self._created:
                connection.execute(text(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
        self._admin.dispose()


@pytest.fixture(scope="session")
def database_server() -> Iterator[DatabaseServer]:
    server = DatabaseServer(_server_url())
    yield server
    server.drop_all()


@pytest.fixture(scope="session")
def migrated_database_url(database_server: DatabaseServer) -> URL:
    url = database_server.create()
    upgrade_to_head(url.render_as_string(hide_password=False))
    return url


@pytest.fixture
def empty_database_url(database_server: DatabaseServer) -> str:
    """A fresh database with no migrations applied."""
    return database_server.create().render_as_string(hide_password=False)


def _truncate_all_tables(db: Database) -> None:
    """Empty every application table (keeps the migration history).

    Table names cannot be bound parameters, so each one is quoted by the dialect's identifier
    preparer, which also escapes it.
    """
    with db.engine.begin() as connection:
        tables = connection.execute(
            text(
                "SELECT tablename FROM pg_tables "
                "WHERE schemaname = 'public' AND tablename <> 'alembic_version'"
            )
        ).scalars()
        quote = connection.dialect.identifier_preparer.quote
        names = ", ".join(quote(name) for name in tables)
        if names:
            connection.execute(text(f"TRUNCATE {names} RESTART IDENTITY CASCADE"))


@pytest.fixture
def database(migrated_database_url: URL) -> Iterator[Database]:
    """A migrated database with every table emptied before the test runs."""
    db = Database(migrated_database_url.render_as_string(hide_password=False))
    _truncate_all_tables(db)
    yield db
    db.dispose()


@pytest.fixture
def now() -> Ticks:
    """A fresh clock for each test."""
    return Ticks()


@pytest.fixture
def seeded(now: Ticks) -> Seeded:
    return Seeded(now)
