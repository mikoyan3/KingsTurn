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


def alembic_config(url: str | None = None) -> Config:
    """Alembic's settings for these migrations; a command on a database needs its ``url``."""
    config = Config()
    config.set_main_option("script_location", _SCRIPT_LOCATION)
    config.attributes["database_url"] = url
    return config


def upgrade_to_head(url: str) -> None:
    """Apply every migration that the database at ``url`` has not seen yet."""
    upgrade_to(url, "head")


def upgrade_to(url: str, revision: str) -> None:
    """Migrate the database at ``url`` up to ``revision`` (an id, or ``head``)."""
    command.upgrade(alembic_config(url), revision)


@cache
def head_revision() -> str | None:
    """The newest migration revision shipped with this code (read once per process)."""
    return ScriptDirectory.from_config(alembic_config()).get_current_head()


def current_revision(connection: Connection) -> str | None:
    """The migration revision the connected database is at (``None`` if never migrated)."""
    return MigrationContext.configure(connection).get_current_revision()
