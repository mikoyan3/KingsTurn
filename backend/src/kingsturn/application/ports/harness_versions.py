"""Persistence port for Harness versions and their lineage (#28, ADR-0006)."""

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol
from uuid import UUID

from kingsturn.domain.harness import HarnessVersion


@dataclass(frozen=True)
class HarnessVersionEntry:
    """A stored Harness version with its lineage.

    ``based_on_id`` is the version it was made from ("New version from this"), ``None`` for a
    first version; ``change_note`` says what changed and why. Versions stored before notes existed
    may have none.
    """

    version: HarnessVersion
    based_on_id: UUID | None
    change_note: str | None
    created_at: datetime


class HarnessVersionNameTaken(Exception):  # noqa: N818 - domain wording
    """Another Harness version already has this name."""

    def __init__(self, name: str) -> None:
        super().__init__(f"A Harness version named {name!r} already exists")
        self.name = name


class HarnessVersionRepository(Protocol):
    """Stores Harness versions. There is no update: a stored version never changes."""

    def list_harness_versions(
        self, *, after: UUID | None = None, limit: int | None = None
    ) -> list[HarnessVersionEntry]:
        """The Harness versions, oldest first: a page of them (``ports/pages.py``).

        Raises ``UnknownCursor`` if ``after`` names no Harness version.
        """
        ...

    def get_harness_version(self, version_id: UUID) -> HarnessVersionEntry | None:
        """The Harness version, or ``None``."""
        ...

    def add_harness_version(self, entry: HarnessVersionEntry) -> None:
        """Store a new version. Raises ``HarnessVersionNameTaken`` if its name is in use."""
        ...
