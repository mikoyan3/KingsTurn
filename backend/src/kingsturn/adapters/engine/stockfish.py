"""The Referee port served by Stockfish over UCI (python-chess), #125.

One Engine process, started at the first search and reused. Searches run one at a time (a lock),
because the worker and the API share the Referee. Before every search the Engine is told a new
game starts (``ucinewgame``, which clears its hash), so each position's result depends only on the
position, its move history and the Referee settings, never on what was searched before it. With a
fixed node count on one thread that makes every Evaluation repeatable (research design §11).
"""

import asyncio
import os
import shutil
from pathlib import Path

import chess
import chess.engine

from kingsturn.domain.move_quality import EngineLine, Score
from kingsturn.domain.referee import RefereeSettings

# Where the Debian ``stockfish`` package installs the binary (not on a non-root PATH).
DEBIAN_STOCKFISH = Path("/usr/games/stockfish")


def find_stockfish() -> str | None:
    """The Stockfish binary: ``KINGSTURN_STOCKFISH_PATH``, else on the PATH, else Debian's."""
    configured = os.environ.get("KINGSTURN_STOCKFISH_PATH")
    if configured:
        return configured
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
        if self._engine is None:
            raise RuntimeError("the Engine has not been started; search a position first")
        return str(self._engine.id.get("name", "unknown engine"))

    async def analyse(
        self, board: chess.Board, settings: RefereeSettings
    ) -> tuple[EngineLine, ...]:
        if self._lock is None:
            self._lock = asyncio.Lock()
        async with self._lock:
            engine = await self._started(settings)
            infos = await engine.analyse(
                board,
                chess.engine.Limit(nodes=settings.nodes),
                multipv=settings.multipv,
                game=object(),  # a new game for every search: ucinewgame, a cleared hash
            )
        return tuple(_line(info, board.turn) for info in infos if info.get("pv"))

    async def aclose(self) -> None:
        """Stop the Engine process, if it was started."""
        if self._engine is not None:
            await self._engine.quit()
            self._engine = None
            self._configured = None

    async def _started(self, settings: RefereeSettings) -> chess.engine.UciProtocol:
        if self._engine is None:
            _, self._engine = await chess.engine.popen_uci(self._path)
        wanted = (settings.threads, settings.hash_mb)
        if self._configured != wanted:
            await self._engine.configure({"Threads": settings.threads, "Hash": settings.hash_mb})
            self._configured = wanted
        return self._engine


def _line(info: chess.engine.InfoDict, side_to_move: chess.Color) -> EngineLine:
    pov = info["score"].pov(side_to_move)
    mate = pov.mate()
    score = Score(mate=mate) if mate is not None else Score(centipawns=pov.score())
    return EngineLine(info["pv"][0].uci(), score)
