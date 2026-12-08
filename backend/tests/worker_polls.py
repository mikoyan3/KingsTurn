"""Counts the Game worker's polls of the queue, so a test waits on real polls, not the clock.

The app announces each poll through ``AppDependencies.worker_polled`` (#148). A test that must show
the worker did *not* do something (claim a Game, say) waits for a few more polls and then looks:
however slow the runner, those polls really happened. A sleep could not promise that (#160).

``polled`` is called after a poll's claim attempt has returned, Game played or not. So of the polls
a test waits for, all but the first began after the wait did, and a Game claimed by any of them has
been played by the time the wait returns.
"""

import threading

POLL_TIMEOUT_SECONDS = 10


class Polls:
    """Counts the worker's polls; a test waits for a number of polls after a given moment."""

    def __init__(self) -> None:
        self._count = 0
        self._changed = threading.Condition()

    def __call__(self) -> None:
        with self._changed:
            self._count += 1
            self._changed.notify_all()

    def wait_for_more(self, polls: int, timeout: float = POLL_TIMEOUT_SECONDS) -> bool:
        """Whether the worker polled ``polls`` more times within ``timeout`` seconds."""
        with self._changed:
            target = self._count + polls
            return self._changed.wait_for(lambda: self._count >= target, timeout)
