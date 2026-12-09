"""One connection string serves KingsTurn and the Game runner job's scaler (#35).

The scaler is not Python: it takes a plain ``postgresql://`` URL and refuses the driver name that
SQLAlchemy wants in it. Both forms are accepted, so one Key Vault secret serves both.
"""

import pytest

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.migrations import upgrade_to_head
from kingsturn.config import Settings


@pytest.mark.parametrize("scheme", ["postgresql", "postgresql+psycopg"])
def test_a_database_is_migrated_and_read_with_either_url_scheme(
    empty_database_url: str, scheme: str
) -> None:
    url = Settings(database_url=f"{scheme}://{empty_database_url.partition('://')[2]}").database_url
    assert url is not None

    upgrade_to_head(url)
    database = Database(url)

    assert database.health().schema_up_to_date is True
    database.dispose()
