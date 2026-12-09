"""Persistence port for Evaluation sets (CONTEXT.md: Evaluation, Referee settings)."""

from typing import Protocol
from uuid import UUID

from kingsturn.domain.evaluations import GameEvaluation


class EvaluationRepository(Protocol):
    """Stores the Evaluation sets of finished Games. A stored set is never changed."""

    def add_evaluation(self, game_id: UUID, evaluation: GameEvaluation) -> None:
        """Store a new Evaluation set of the Game, next to any earlier ones."""
        ...

    def evaluations(
        self, game_id: UUID, *, after: UUID | None = None, limit: int | None = None
    ) -> list[GameEvaluation]:
        """The Game's Evaluation sets, oldest first (empty if it has none): a page of them.

        ``after`` and ``limit`` as in ``ports/pages.py``; raises ``UnknownCursor`` if ``after``
        names no Evaluation set of this Game.
        """
        ...
