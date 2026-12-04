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
    upgrade_to(url, "head")


def upgrade_to(url: str, revision: str) -> None:
    """Migrate the database at ``url`` up to ``revision`` (an id, or ``head``)."""
    command.upgrade(_config(url), revision)


def downgrade_to(url: str, revision: str) -> None:
    """Migrate the database at ``url`` down to ``revision`` (an id, or relative such as ``-1``)."""
    command.downgrade(_config(url), revision)


def revisions() -> list[str]:
    """Every migration revision shipped with this code, oldest first."""
    script = ScriptDirectory.from_config(_config())
    return [rev.revision for rev in reversed(list(script.walk_revisions()))]


@cache
def head_revision() -> str | None:
    """The newest migration revision shipped with this code (read once per process)."""
    return ScriptDirectory.from_config(_config()).get_current_head()


def current_revision(connection: Connection) -> str | None:
    """The migration revision the connected database is at (``None`` if never migrated)."""
    return MigrationContext.configure(connection).get_current_revision()
