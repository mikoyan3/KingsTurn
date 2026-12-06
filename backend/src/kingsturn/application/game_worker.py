"""Plays queued Games, one at a time (#66).

``POST /api/games`` only queues a Game; a ``GameWorker`` claims queued Games from the repository and
plays each with ``play_recorded_game``. The worker knows nothing about FastAPI or how it is hosted:
today the API process runs ``run_forever`` as a background task of its lifespan; later the same
class can run in a Container Apps Job (#35). Several workers are safe, because
``claim_next_queued`` hands each Game to exactly one of them.

Stopping: cancel the task running ``run_forever``. A Game being played is not touched on the way
out (its Turns so far stay stored, its status stays ``running``); the next worker's start-up sweep
(#68, ``game_sweep``) aborts it.
"""

import asyncio
import logging
from collections.abc import Awaitable, Callable
from contextlib import AbstractContextManager, nullcontext
from uuid import UUID

from kingsturn.application.game_runner import Clock, GameSetup, play_recorded_game
from kingsturn.application.game_sweep import sweep_orphaned_games
from kingsturn.application.ports.games import GameRepository
from kingsturn.application.ports.model_client import ModelClient
from kingsturn.application.ports.tools import ToolServer

logger = logging.getLogger(__name__)

# Tags log lines written inside the block with an ID (``observability.bound_request_id``).
RequestContext = Callable[[str], AbstractContextManager[None]]


def _no_request_context(request_id: str) -> AbstractContextManager[None]:
    return nullcontext()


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
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        request_context: RequestContext = _no_request_context,
    ) -> None:
        self._games = games
        self._model_client = model_client
        self._tool_server = tool_server
        self._now = now
        self._poll_interval_seconds = poll_interval_seconds
        self._sleep = sleep
        self._request_context = request_context

    async def run_once(self) -> UUID | None:
        """Claim the oldest queued Game and play it. Return its id, or ``None`` if none waits.

        A Game that fails is already marked aborted and its cause logged; it still counts as played,
        so the next one is claimed at once. Only a failure to claim raises.
        """
        claimed = self._games.claim_next_queued(claimed_at=self._now())
        if claimed is None:
            return None
        with self._request_context(f"game-{claimed.game_id}"):
            logger.info("Playing Game %s", claimed.game_id)
            try:
                completed = await play_recorded_game(
                    claimed.game_id,
                    GameSetup(
                        experiment_id=claimed.experiment_id,
                        white=claimed.white,
                        black=claimed.black,
                        start_fen=claimed.start_fen,
                    ),
                    model_client=self._model_client,
                    tool_server=self._tool_server,
                    games=self._games,
                    now=self._now,
                )
            except Exception:
                logger.error("Game %s failed and was not completed", claimed.game_id)
            else:
                if completed:
                    logger.info("Game %s is over", claimed.game_id)
        return claimed.game_id

    async def sweep(self) -> list[UUID]:
        """Abort every Game left ``running`` by a worker that died (#68); return their ids.

        Valid only while this is the one worker (see ``game_sweep``). Runs before any claim, so
        nothing this worker plays itself is ever swept.
        """
        return await asyncio.to_thread(sweep_orphaned_games, self._games, self._now)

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
            if played is None:
                await self._sleep(self._poll_interval_seconds)
