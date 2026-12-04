"""``python -m kingsturn.adapters.persistence.migrations``: migrate, then seed, the database."""

import sys

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.migrations import upgrade_to_head
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.config import get_settings


def main() -> int:
    url = get_settings().database_url
    if url is None:
        print("KINGSTURN_DATABASE_URL is not set; nothing to migrate.", file=sys.stderr)
        return 1
    upgrade_to_head(url)
    print("Database schema is at the newest migration.")
    database = Database(url)
    seed_slice_one(database)
    database.dispose()
    print("Seeded configuration is present.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
