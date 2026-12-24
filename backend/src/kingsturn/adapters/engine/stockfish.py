"""The Referee port served by Stockfish over UCI (python-chess), #125.

One Engine process, started at the first search and reused. Searches run one at a time (a lock),
because the worker and the API share the Referee. Before every search the Engine is told a new
game starts (``ucinewgame``, which clears its hash), so each position's result depends only on the
position, its move history and the Referee settings, never on what was searched before it. With a
fixed node count on one thread that makes every Evaluation repeatable (research design §11).
"""

import asyncio
import logging
import shutil
from pathlib import Path

import chess
import chess.engine

from kingsturn.domain.move_quality import EngineLine, Evaluation
from kingsturn.domain.referee import RefereeSettings

# A bound on one search, far above the ~2 s that 1,000,000 nodes take, so a hung Engine cannot
# stop the Game worker for good.
SEARCH_TIMEOUT_SECONDS = 300.0

# How long a failed Engine is given to quit before it is left to the operating system.
QUIT_TIMEOUT_SECONDS = 5.0

# Where the Debian ``stockfish`` package installs the binary (not on a non-root PATH).
DEBIAN_STOCKFISH = Path("/usr/games/stockfish")

logger = logging.getLogger(__name__)


def find_stockfish() -> str | None:
    """The Stockfish binary when none is configured: on the PATH, else Debian's.

    A configured path is ``Settings.stockfish_path`` (``KINGSTURN_STOCKFISH_PATH``), which the
    composition root prefers; this adapter never reads the environment itself (audit ARCH-8).
    """
    on_path = shutil.which("stockfish")
    if on_path:
        return on_path
    return str(DEBIAN_STOCKFISH) if DEBIAN_STOCKFISH.exists() else None


class StockfishReferee:
    """A ``Referee`` backed by one Stockfish process."""

    def __init__(self, path: str) -> None:
        self._path = path
        self._engine: chess.engine.UciProtocol | None = None
        self._configured: tuple[int, int] | None = None
        self._lock: asyncio.Lock | None = None

    @property
    def engine(self) -> str:
        """The Engine's name and version. Raises ``RuntimeError`` before the first search."""
        if self._engine is None:
            raise RuntimeError("the Engine has not been started; search a position first")
        return str(self._engine.id.get("name", "unknown engine"))

    async def analyse(
        self, board: chess.Board, settings: RefereeSettings
    ) -> tuple[EngineLine, ...]:
        if self._lock is None:
            self._lock = asyncio.Lock()
        async with self._lock:
            try:
                async with asyncio.timeout(SEARCH_TIMEOUT_SECONDS):
                    engine = await self._started(settings)
                    reports = await engine.analyse(
                        board,
                        chess.engine.Limit(nodes=settings.nodes),
                        multipv=settings.multipv,
                        game=object(),  # a new game for every search: ucinewgame, a cleared hash
                    )
            except BaseException:
                # A dead, hung or confused Engine is replaced: the next search starts a new one.
                await self._discard()
                raise
        lines = tuple(_line(report, board.turn) for report in reports if report.get("pv"))
        if not lines:
            raise RuntimeError(f"the Engine returned no line for {board.fen()}")
        return lines

    async def aclose(self) -> None:
        """Stop the Engine process, if it was started."""
        if self._engine is not None:
            await self._engine.quit()
            self._engine = None
            self._configured = None

    async def _discard(self) -> None:
        """Forget the Engine process after a failure, stopping it if it still answers."""
        engine, self._engine, self._configured = self._engine, None, None
        if engine is None:
            return
        try:
            async with asyncio.timeout(QUIT_TIMEOUT_SECONDS):
                await engine.quit()
        except Exception:
            # Whatever a broken process raises here must not replace the error that broke it.
            logger.warning(
                "A failed Engine did not quit; it is left to the operating system", exc_info=True
            )

    async def _started(self, settings: RefereeSettings) -> chess.engine.UciProtocol:
        if self._engine is None:
            _, self._engine = await chess.engine.popen_uci(self._path)
        wanted = (settings.threads, settings.hash_mb)
        if self._configured != wanted:
            await self._engine.configure({"Threads": settings.threads, "Hash": settings.hash_mb})
            self._configured = wanted
        return self._engine


def _line(report: chess.engine.InfoDict, side_to_move: chess.Color) -> EngineLine:
    pov = report["score"].pov(side_to_move)
    mate = pov.mate()
    evaluation = Evaluation(mate=mate) if mate is not None else Evaluation(centipawns=pov.score())
    return EngineLine(report["pv"][0].uci(), evaluation)
