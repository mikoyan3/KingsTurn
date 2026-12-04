"""Alembic environment: runs migrations online against the URL passed in by the caller."""

from alembic import context
from sqlalchemy import create_engine, pool

from kingsturn.adapters.persistence import tables  # noqa: F401 - registers the tables
from kingsturn.adapters.persistence.orm import Base

url = context.config.attributes["database_url"]
engine = create_engine(url, poolclass=pool.NullPool)
with engine.connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
engine.dispose()
