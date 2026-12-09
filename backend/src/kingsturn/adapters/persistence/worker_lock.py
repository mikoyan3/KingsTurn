"""The worker lock port's SQL adapter (#35, ADR-0034): a PostgreSQL session advisory lock.

The lock belongs to one open connection. PostgreSQL frees it when that connection ends, however it
ends, so a worker that is killed never leaves the lock behind.
"""

import logging

from sqlalchemy import func, select
from sqlalchemy.engine import Connection
from sqlalchemy.exc import DBAPIError

from kingsturn.adapters.persistence.database import Database

WORKER_LOCK_KEY = 35_000_001
"""Names the lock among the database's advisory locks. Every release must use the same key."""

logger = logging.getLogger(__name__)


class SqlWorkerLock:
    """Holds the one worker lock of a database on a connection of its own."""

    def __init__(self, database: Database) -> None:
        self._engine = database.engine
        self._connection: Connection | None = None

    def hold(self) -> bool:
        if self._connection is None:
            return self._take()
        try:
            self._connection.execute(select(1))
        except DBAPIError:
            logger.warning("The connection holding the worker lock was lost", exc_info=True)
            self._drop(self._connection)
            return False
        return True

    def release(self) -> None:
        if self._connection is None:
            return
        try:
            # Unlocked explicitly: closing alone frees the lock only once the server notices.
            self._connection.execute(select(func.pg_advisory_unlock(WORKER_LOCK_KEY)))
        except DBAPIError:
            logger.warning("The connection holding the worker lock was lost", exc_info=True)
        self._drop(self._connection)

    def _take(self) -> bool:
        # Autocommit: the connection stays open for hours and must not sit in a transaction.
        connection = self._engine.connect().execution_options(isolation_level="AUTOCOMMIT")
        taken = False
        try:
            taken = bool(connection.scalar(select(func.pg_try_advisory_lock(WORKER_LOCK_KEY))))
        finally:
            if not taken:
                connection.close()
        if taken:
            self._connection = connection
        return taken

    def _drop(self, connection: Connection) -> None:
        """End the connection itself, not only its loan: a pooled one would keep the lock."""
        connection.invalidate()
        connection.close()
        self._connection = None
