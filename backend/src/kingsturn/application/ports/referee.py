"""The Referee port: an Engine that searches a position (CONTEXT.md: Engine, Evaluation)."""

from typing import Protocol

import chess

from kingsturn.domain.move_quality import EngineLine
from kingsturn.domain.referee import RefereeSettings


class Referee(Protocol):
    """Searches positions with given Referee settings."""

    @property
    def engine(self) -> str:
        """The Engine's name and version as it reports itself, e.g. ``Stockfish 17.1``.

        Known only while the Engine runs, as it does after a search that succeeded; otherwise
        reading it may raise ``RuntimeError``.
        """
        ...

    async def analyse(
        self, board: chess.Board, settings: RefereeSettings
    ) -> tuple[EngineLine, ...]:
        """The best lines of the position of ``board``, best first, from the side to move's view.

        ``board`` carries the moves that led to the position, so the Engine sees repetitions.
        Each search starts from a fresh Engine state, so its result does not depend on the order
        positions are searched in. The position is never over (the caller judges those itself).
        At most ``settings.multipv`` lines, fewer when there are fewer legal moves.
        """
        ...
