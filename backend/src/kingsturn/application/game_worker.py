"""Plays queued Games, one at a time (#66).

``POST /api/games`` only queues a Game; a ``GameWorker`` claims queued Games through the Game
lifecycle (``game_lifecycle.py``) and plays each with ``play_recorded_game``. The worker keeps
scheduling, polling and logging context; the lifecycle owns every change of a Game's status. The
worker knows nothing about FastAPI or how it is hosted: today the API process runs ``run_forever``
as a background task of its lifespan; later the same class can run in a Container Apps Job (#35).
Several workers are safe, because ``claim_next_queued`` hands each Game to exactly one of them.

A finished Game is then evaluated by the Referee (#125), when the worker has one, before the next
Game is claimed: Evaluations are made one at a time, like Games.

Stopping: cancel the task running ``run_forever``. A Game being played is not touched on the way
out (its Turns so far stay stored, its status stays ``running``); the next worker's start-up sweep
(#68, ``GameLifecycle.sweep_orphaned``) aborts or finishes it.
"""

import logging
from collections.abc import Awaitable, Callable
from contextlib import AbstractContextManager, nullcontext
from uuid import UUID

import anyio

from kingsturn.application.game_evaluation import GameEvaluator, GameNotEvaluable
from kingsturn.application.game_lifecycle import GameLifecycle
from kingsturn.application.game_runner import play_recorded_game
from kingsturn.application.ports.clock import Clock
from kingsturn.application.ports.games import GameQueue, GameRepository
from kingsturn.application.ports.model_client import ModelClient
from kingsturn.application.ports.tools import ToolServer
from kingsturn.application.spending_guard import SpendingGuard
from kingsturn.domain.referee import REFEREE_SETTINGS_V1, RefereeSettings

logger = logging.getLogger(__name__)

# Tags log lines written inside the block with an ID (``observability.bound_request_id``).
RequestContext = Callable[[str], AbstractContextManager[None]]


def _no_request_context(request_id: str) -> AbstractContextManager[None]:
    return nullcontext()


def _ignore_poll() -> None:
    return None


class GameWorker:
    """Claims queued Games and plays them, one at a time."""

    def __init__(
        self,
        games: GameRepository,
        *,
        model_client: ModelClient,
        tool_server: ToolServer,
        now: Clock,
        poll_interval_seconds: float = 1.0,
        sleep: Callable[[float], Awaitable[None]] = anyio.sleep,
        request_context: RequestContext = _no_request_context,
        evaluator: GameEvaluator | None = None,
        referee_settings: RefereeSettings = REFEREE_SETTINGS_V1,
        queue: GameQueue | None = None,
        spending_guard: SpendingGuard | None = None,
        polled: Callable[[], None] = _ignore_poll,
    ) -> None:
        self._lifecycle = GameLifecycle(games, now)
        self._model_client = model_client
        self._tool_server = tool_server
        self._poll_interval_seconds = poll_interval_seconds
        self._sleep = sleep
        self._request_context = request_context
        self._evaluator = evaluator
        self._referee_settings = referee_settings
        self._queue = queue
        self._spending_guard = spending_guard
        self._held_reason: str | None = None
        # Called after every poll of the queue, so a test can wait for real polls (#148).
        self._polled = polled

    async def run_once(self) -> UUID | None:
        """Claim the oldest queued Game and play it. Return its id, or ``None`` if none waits.

        A Game that fails is already marked aborted and its cause logged; it still counts as played,
        so the next one is claimed at once. Only a failure to claim raises.

        Claims nothing while "Stop after current Game" is requested through ``queue`` (#26): the
        request is read before each claim, so the Game being played is never interrupted.

        Claims nothing either while the next Game could break a Spending cap (#27): checked before
        each claim too, never during a Game.
        """
        if self._queue is not None and self._queue.stop_requested():
            return None
        if self._held_by_spending_cap():
            return None
        claimed = self._lifecycle.claim_next()
        if claimed is None:
            return None
        with self._request_context(f"game-{claimed.game_id}"):
            logger.info("Playing Game %s", claimed.game_id)
            try:
                completed = await play_recorded_game(
                    claimed,
                    model_client=self._model_client,
                    tool_server=self._tool_server,
                    lifecycle=self._lifecycle,
                )
            except Exception:
                logger.error("Game %s failed and was not completed", claimed.game_id)
            else:
                if completed:
                    logger.info("Game %s is over", claimed.game_id)
                    await self._evaluate(claimed.game_id)
        return claimed.game_id

    def _held_by_spending_cap(self) -> bool:
        """Whether ``spending_guard`` holds the queue; a new reason is logged once, not per poll.

        Also holds when the guard saw no queued Game: a Game queued since then would otherwise be
        claimed unchecked. It is checked at the next poll.
        """
        if self._spending_guard is None:
            return False
        check = self._spending_guard.check_next()
        reason = None if check is None else check.held_reason
        if reason is not None and reason != self._held_reason:
            logger.warning("The Game queue is held: %s", reason)
        self._held_reason = reason
        return check is None or reason is not None

    async def _evaluate(self, game_id: UUID) -> None:
        """Evaluate a Game that is over with the Referee (#125), if this worker has one.

        An aborted Game is not evaluated. A Referee failure is logged and changes nothing: the
        Game stays finished and can be evaluated later through the API.
        """
        if self._evaluator is None:
            return
        try:
            await self._evaluator.evaluate(game_id, self._referee_settings)
        except GameNotEvaluable:
            return
        except Exception:
            logger.exception("Game %s could not be evaluated", game_id)
        else:
            logger.info("Game %s was evaluated", game_id)

    async def sweep(self) -> list[UUID]:
        """Close every Game left ``running`` by a worker that died (#68); return their ids.

        Valid only while this is the one worker (see ``GameLifecycle.sweep_orphaned``). Runs before
        any claim, so nothing this worker plays itself is ever swept.
        """
        swept = await anyio.to_thread.run_sync(self._lifecycle.sweep_orphaned)
        for game_id in swept:
            # A Game the sweep finished is evaluated like one this worker played; an aborted one
            # is skipped by ``_evaluate`` (#125).
            await self._evaluate(game_id)
        return swept

    async def run_forever(self) -> None:
        """Sweep stale Games, then play queued Games as they arrive, until cancelled.

        No failure stops the loop, not even a failed sweep (it is logged; the Games stay running
        and are swept at the next start).
        """
        try:
            await self.sweep()
        except Exception:
            logger.exception("The stale-Game sweep failed; starting without it")
        while True:
            try:
                played = await self.run_once()
            except Exception:
                logger.exception("The Game worker could not claim a Game; retrying")
                played = None
            self._polled()
            if played is None:
                await self._sleep(self._poll_interval_seconds)
