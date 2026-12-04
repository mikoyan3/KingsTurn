"""Connection to the KingsTurn database and the health information the API reports about it."""

import logging
from dataclasses import dataclass
from typing import Literal

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError

from kingsturn.adapters.persistence.migrations import current_revision, head_revision

DatabaseStatus = Literal["ok", "unreachable", "not-configured"]

CONNECT_TIMEOUT_SECONDS = 3

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class DatabaseHealth:
    """Whether the database answers, and whether its schema is at the newest migration."""

    status: DatabaseStatus
    schema_up_to_date: bool | None


NOT_CONFIGURED = DatabaseHealth(status="not-configured", schema_up_to_date=None)


class Database:
    """One PostgreSQL database, reached through a SQLAlchemy engine."""

    def __init__(self, url: str) -> None:
        self.engine: Engine = create_engine(
            url,
            pool_pre_ping=True,
            connect_args={"connect_timeout": CONNECT_TIMEOUT_SECONDS},
        )

    def health(self) -> DatabaseHealth:
        """Report reachability and whether the schema matches the newest migration."""
        try:
            with self.engine.connect() as connection:
                revision = current_revision(connection)
        except SQLAlchemyError:
            # Connection failures, missing privileges, a broken migration table: all mean the
            # database cannot answer the question, which is what this status reports.
            logger.warning(
                "Database health check failed",
                exc_info=True,
                extra={"database": self.engine.url.render_as_string(hide_password=True)},
            )
            return DatabaseHealth(status="unreachable", schema_up_to_date=None)
        return DatabaseHealth(status="ok", schema_up_to_date=revision == head_revision())

    def truncate_all_tables(self) -> None:
        """Empty every application table (keeps the migration history). Used by tests."""
        with self.engine.begin() as connection:
            tables = connection.execute(
                text(
                    "SELECT tablename FROM pg_tables "
                    "WHERE schemaname = 'public' AND tablename <> 'alembic_version'"
                )
            ).scalars()
            names = ", ".join(f'"{name}"' for name in tables)
            if names:
                connection.execute(text(f"TRUNCATE {names} RESTART IDENTITY CASCADE"))

    def dispose(self) -> None:
        """Close every pooled connection."""
        self.engine.dispose()
