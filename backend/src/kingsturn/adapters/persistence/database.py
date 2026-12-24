"""Connection to the KingsTurn database and the health information the API reports about it."""

import logging
from dataclasses import dataclass
from typing import Literal

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from kingsturn.adapters.persistence.migrations import current_revision, head_revision

# Not a ``type`` statement: Pydantic would publish it as a named schema, changing the API.
DatabaseStatus = Literal["ok", "unreachable", "not-configured"]

CONNECT_TIMEOUT_SECONDS = 3
KEEPALIVE_IDLE_SECONDS = 60
"""Azure drops outbound connections idle for about 4 minutes. The worker lock's connection is idle
for a whole Game (#35), so it must be probed well before that."""
KEEPALIVE_INTERVAL_SECONDS = 10
KEEPALIVE_COUNT = 3
UNACKNOWLEDGED_TIMEOUT_MS = 30_000
"""A connection whose data is not acknowledged for this long is dead. Linux would otherwise retry
for about 15 minutes, and a query sent on it would wait that long."""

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
            connect_args={
                "connect_timeout": CONNECT_TIMEOUT_SECONDS,
                "keepalives_idle": KEEPALIVE_IDLE_SECONDS,
                "keepalives_interval": KEEPALIVE_INTERVAL_SECONDS,
                "keepalives_count": KEEPALIVE_COUNT,
                "tcp_user_timeout": UNACKNOWLEDGED_TIMEOUT_MS,
            },
        )
        # The one session factory every SQL repository opens its sessions from (#165).
        self.sessions: sessionmaker[Session] = sessionmaker(self.engine)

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

    def dispose(self) -> None:
        """Close every pooled connection."""
        self.engine.dispose()
