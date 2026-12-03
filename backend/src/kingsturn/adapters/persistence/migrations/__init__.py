"""Alembic migrations, shipped inside the package so every image (dev and runtime) can run them.

Run them with ``python -m kingsturn.adapters.persistence.migrations`` (reads
``KINGSTURN_DATABASE_URL``), or call :func:`upgrade_to_head` from code.
"""

from functools import cache
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy.engine import Connection

_SCRIPT_LOCATION = str(Path(__file__).parent)


def _config(url: str | None = None) -> Config:
    config = Config()
    config.set_main_option("script_location", _SCRIPT_LOCATION)
    config.attributes["database_url"] = url
    return config


def upgrade_to_head(url: str) -> None:
    """Apply every migration that the database at ``url`` has not seen yet."""
    command.upgrade(_config(url), "head")


@cache
def head_revision() -> str | None:
    """The newest migration revision shipped with this code (read once per process)."""
    return ScriptDirectory.from_config(_config()).get_current_head()


def current_revision(connection: Connection) -> str | None:
    """The migration revision the connected database is at (``None`` if never migrated)."""
    return MigrationContext.configure(connection).get_current_revision()
