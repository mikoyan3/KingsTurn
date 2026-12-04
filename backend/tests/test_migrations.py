"""The migrations build exactly the schema the ORM tables describe."""

from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext

from kingsturn.adapters.persistence import tables  # noqa: F401 - registers the tables
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.orm import Base


def test_migrated_schema_matches_the_orm_tables(database: Database) -> None:
    with database.engine.connect() as connection:
        differences = compare_metadata(MigrationContext.configure(connection), Base.metadata)

    assert differences == []
