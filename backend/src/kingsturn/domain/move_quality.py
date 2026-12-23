"""Move quality metrics, definitions version 1 (CONTEXT.md: Move quality metrics).

Pure functions from the Referee's Evaluations to Winning chances, move classes, Accuracy and
centipawn loss. The formulas are Lichess's (published in its source); the Good, Best and Great
classes are KingsTurn's own. Every number here is recorded in docs/thesis/experiments.md, and a
change to any of them is a new ``METRIC_DEFINITIONS_VERSION``, never an edit of v1.
"""

import math
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from enum import StrEnum

METRIC_DEFINITIONS_VERSION = "v1"

# Lichess: an Evaluation is capped at ±1000 centipawns before it is converted.
_CENTIPAWN_CAP = 1000
_WINNING_CHANCES_SLOPE = 0.00368208


class MoveClass(StrEnum):
    """The class of a Move. The stored strings never change."""

    BLUNDER = "blunder"
    MISTAKE = "mistake"
    INACCURACY = "inaccuracy"
    GOOD = "good"
    BEST = "best"
    GREAT = "great"


# Lowest loss in Winning chances of each class (Lichess), from the worst down. Public so that a
# page explaining the classes reads them here instead of copying them (#292).
LOSS_THRESHOLDS: tuple[tuple[float, MoveClass], ...] = (
    (0.30, MoveClass.BLUNDER),
    (0.20, MoveClass.MISTAKE),
    (0.10, MoveClass.INACCURACY),
)


@dataclass(frozen=True, kw_only=True)
class Evaluation:
    """An Evaluation of a position from the side to move's point of view.

    Exactly one of ``centipawns`` or ``mate`` is set. ``mate`` is the number of moves to mate:
    positive when the side to move mates, negative when it is mated, 0 when it is checkmated.
    """

    centipawns: int | None = None
    mate: int | None = None

    def __post_init__(self) -> None:
        if (self.centipawns is None) == (self.mate is None):
            raise ValueError("an Evaluation has either centipawns or a mate distance, not both")


def winning_chances(evaluation: Evaluation) -> float:
    """The Evaluation as a value from -1 (lost) to +1 (won) for the side to move; mate is ±1."""
    if evaluation.mate is not None:
        return 1.0 if evaluation.mate > 0 else -1.0
    return 2 / (1 + math.exp(-_WINNING_CHANCES_SLOPE * _centipawns(evaluation))) - 1


def class_for_loss(loss: float) -> MoveClass:
    """The class of a Move that is not the Referee's top move, from the Winning chances it lost."""
    for threshold, move_class in LOSS_THRESHOLDS:
        if loss >= threshold:
            return move_class
    return MoveClass.GOOD


# A Best move is Great when the second-best line loses at least this much (KingsTurn).
_GREAT_GAP = 0.20
# Lichess per-move Accuracy: an exponential fit of Accuracy to the loss in win percent.
_ACCURACY_A = 103.1668100711649
_ACCURACY_K = 0.04354415386753951
_ACCURACY_B = -3.166924740191411
_ACCURACY_UNCERTAINTY_BONUS = 1.0


@dataclass(frozen=True)
class EngineLine:
    """One line of the Referee's search (MultiPV): its first move in UCI and its Evaluation."""

    move_uci: str
    evaluation: Evaluation


@dataclass(frozen=True, kw_only=True)
class MoveJudgement:
    """How good one Move was. Winning chances are from the mover's point of view.

    ``loss`` is ``winning_chances_before - winning_chances_after`` and is negative when the
    Move turned out better than the Referee expected. ``accuracy`` is Lichess's per-move
    Accuracy (0 to 100); ``centipawn_loss`` is 0 to 1000.
    """

    move_class: MoveClass
    winning_chances_before: float
    winning_chances_after: float
    loss: float
    centipawn_loss: int
    accuracy: float


def judge_move(*, lines: Sequence[EngineLine], played_uci: str, after: Evaluation) -> MoveJudgement:
    """Judge a Move from the Referee's lines before it and its Evaluation of the position after it.

    ``lines`` are the before-position's MultiPV lines, best first, from the mover's point of
    view. ``after`` is the Evaluation of the position after the Move from the opponent's point of
    view (the side to move there). The Referee's top move is Best, or Great when every other
    move loses at least 0.20, whatever its loss (decided 2026-12-07, #125); any other Move is
    classed by its loss.
    """
    best = lines[0]
    before = winning_chances(best.evaluation)
    after_for_mover = -winning_chances(after)
    loss = before - after_for_mover
    if played_uci == best.move_uci:
        is_only_move = (
            len(lines) > 1 and before - winning_chances(lines[1].evaluation) >= _GREAT_GAP
        )
        move_class = MoveClass.GREAT if is_only_move else MoveClass.BEST
    else:
        move_class = class_for_loss(loss)
    centipawn_loss = max(0, _centipawns(best.evaluation) + _centipawns(after))
    return MoveJudgement(
        move_class=move_class,
        winning_chances_before=before,
        winning_chances_after=after_for_mover,
        loss=loss,
        centipawn_loss=min(_CENTIPAWN_CAP, centipawn_loss),
        accuracy=_accuracy(before, after_for_mover),
    )


def _centipawns(evaluation: Evaluation) -> int:
    """The Evaluation in centipawns, capped at ±1000; a mate counts as ±1000."""
    match evaluation:
        case Evaluation(mate=int(mate)):
            return _CENTIPAWN_CAP if mate > 0 else -_CENTIPAWN_CAP
        case Evaluation(centipawns=int(centipawns)):
            return max(-_CENTIPAWN_CAP, min(_CENTIPAWN_CAP, centipawns))
        case Evaluation():
            raise ValueError(evaluation)  # unreachable: an Evaluation always has one of the two


def _accuracy(before: float, after: float) -> float:
    """Lichess's per-move Accuracy from Winning chances before and after, as win percents."""
    before_percent = 50 + 50 * before
    after_percent = 50 + 50 * after
    if after_percent >= before_percent:
        return 100.0
    raw = _ACCURACY_A * math.exp(-_ACCURACY_K * (before_percent - after_percent)) + _ACCURACY_B
    return max(0.0, min(100.0, raw + _ACCURACY_UNCERTAINTY_BONUS))


@dataclass(frozen=True, kw_only=True)
class MoveQualityTotals:
    """Totals over a set of judged Moves (one Agent's, or a whole Game's).

    ``accuracy`` is the plain mean of the per-move Accuracy (v1; Lichess's own game Accuracy
    blends a volatility-weighted and a harmonic mean instead). Both averages are ``None`` when
    there are no Moves.
    """

    moves: int
    accuracy: float | None
    average_centipawn_loss: float | None
    class_counts: Mapping[MoveClass, int]


def totals(judgements: Iterable[MoveJudgement]) -> MoveQualityTotals:
    """Mean Accuracy, average centipawn loss and the count of each class over ``judgements``."""
    judged = list(judgements)
    counts = dict.fromkeys(MoveClass, 0)
    for judgement in judged:
        counts[judgement.move_class] += 1
    if not judged:
        return MoveQualityTotals(
            moves=0, accuracy=None, average_centipawn_loss=None, class_counts=counts
        )
    return MoveQualityTotals(
        moves=len(judged),
        accuracy=sum(j.accuracy for j in judged) / len(judged),
        average_centipawn_loss=sum(j.centipawn_loss for j in judged) / len(judged),
        class_counts=counts,
    )
