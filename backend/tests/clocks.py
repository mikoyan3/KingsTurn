"""The clock the PostgreSQL and runner tests stamp their Games with (#162).

These tests need real, increasing times and never assert on a value, so they read the wall clock.
A test that asserts on a time uses a fixed one or ``fakes.FakeClock`` instead.
"""

from datetime import UTC, datetime


def now() -> datetime:
    """The current time in UTC."""
    return datetime.now(UTC)
