"""Persistence port for Evaluation sets (CONTEXT.md: Evaluation, Referee settings)."""

from typing import Protocol
from uuid import UUID

from kingsturn.domain.evaluations import GameEvaluation


class EvaluationRepository(Protocol):
    """Stores the Evaluation sets of finished Games. A stored set is never changed."""

    def add_evaluation(self, game_id: UUID, evaluation: GameEvaluation) -> None:
        """Store a new Evaluation set of the Game, next to any earlier ones."""
        ...

    def evaluations(self, game_id: UUID) -> list[GameEvaluation]:
        """Every Evaluation set of the Game, oldest first (empty if it has none)."""
        ...
