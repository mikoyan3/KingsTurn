"""The worker lock port: at most one Game worker acts at a time, in any process (#35)."""

from typing import Protocol


class WorkerLock(Protocol):
    """A lock over all the processes that can host a Game worker.

    It must free itself when its holder dies, so a crashed worker never blocks the next one.
    """

    def hold(self) -> bool:
        """Take the lock, or confirm it is still held. ``False`` if it is not held now.

        A lock that was held and got lost is reported as ``False`` once before it is tried for
        again, so the caller knows another worker may have acted in between.
        """
        ...

    def release(self) -> None:
        """Give the lock up, if it is held."""
        ...
