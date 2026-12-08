"""An Evaluation set of a Game: every Move judged by the Referee under one Referee settings.

CONTEXT.md: Evaluation, Referee settings, Move quality metrics. Built by the evaluate-a-Game service
(``application/game_evaluation.py``), stored and read back unchanged by the Evaluation repository.
"""

from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

import chess

from kingsturn.domain.move_quality import Evaluation, MoveJudgement, MoveQualityTotals, totals
from kingsturn.domain.referee import RefereeSettings
from kingsturn.domain.sides import color_name


@dataclass(frozen=True, kw_only=True)
class EvaluatedMove:
    """One Move with the Referee's view of it.

    ``best_*`` and ``second_*`` are the Referee's two lines in the position before the Move, from
    the mover's view (``second_*`` is ``None`` when there was one legal move).
    ``evaluation_after`` is the Evaluation of the position after the Move, from the opponent's
    view.
    """

    ply: int
    color: str
    move_uci: str
    best_move_uci: str
    best_evaluation: Evaluation
    second_move_uci: str | None
    second_evaluation: Evaluation | None
    evaluation_after: Evaluation
    judgement: MoveJudgement


@dataclass(frozen=True, kw_only=True)
class GameEvaluation:
    """One Evaluation set of a Game: every Move judged under one Referee settings."""

    id: UUID
    game_id: UUID
    engine: str
    settings: RefereeSettings
    metric_definitions_version: str
    evaluated_at: datetime
    moves: tuple[EvaluatedMove, ...]

    def totals(self, color: chess.Color | None = None) -> MoveQualityTotals:
        """Totals of one side's Moves (``chess.WHITE``/``chess.BLACK``), or of the whole Game."""
        wanted = None if color is None else color_name(color)
        return totals(m.judgement for m in self.moves if wanted in (None, m.color))
