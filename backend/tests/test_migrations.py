"""The migrations build exactly the schema the ORM tables describe, and each one can be undone.

The stairway test walks every revision: upgrade to it, downgrade one step, upgrade again. It
catches a ``downgrade()`` that does not undo its ``upgrade()`` (the re-upgrade then fails on what
was left behind), which matters for rolling back a bad release (ADR-0018).
"""

from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import create_engine, inspect

from kingsturn.adapters.persistence import tables  # noqa: F401 - registers the tables
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.migrations import (
    current_revision,
    downgrade_to,
    revisions,
    upgrade_to,
)
from kingsturn.adapters.persistence.orm import Base


def test_migrated_schema_matches_the_orm_tables(database: Database) -> None:
    with database.engine.connect() as connection:
        differences = compare_metadata(MigrationContext.configure(connection), Base.metadata)

    assert differences == []


def test_every_migration_can_be_undone_and_redone(empty_database_url: str) -> None:
    steps = revisions()
    assert steps, "no migrations found"

    for revision in steps:
        upgrade_to(empty_database_url, revision)
        downgrade_to(empty_database_url, "-1")
        upgrade_to(empty_database_url, revision)

    engine = create_engine(empty_database_url)
    with engine.connect() as connection:
        assert current_revision(connection) == steps[-1]
    engine.dispose()


def test_revisions_are_listed_oldest_first() -> None:
    assert revisions()[:4] == ["0001", "0002", "0003", "0004"]


def test_model_call_costs_are_nullable_so_the_previous_release_keeps_working(
    empty_database_url: str,
) -> None:
    upgrade_to(empty_database_url, "0004")

    engine = create_engine(empty_database_url)
    columns = {c["name"]: c for c in inspect(engine).get_columns("model_calls")}
    engine.dispose()
    assert columns["cost_usd"]["nullable"] is True
    assert columns["price_table_version"]["nullable"] is True
