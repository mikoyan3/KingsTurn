"""An Experiment at a glance (#30): its Games by status, and the Experiment status they give."""

from dataclasses import dataclass
from enum import StrEnum

MAX_EXPERIMENT_NAME_CHARS = 200
"""The longest name of an Experiment (the stored column's length)."""


class ExperimentStatus(StrEnum):
    """Where an Experiment stands, from its Games. More Game pairs can always be queued.

    The stored and served strings never change.
    """

    NEW = "new"
    """No Game has been queued yet."""
    ACTIVE = "active"
    """A Game is queued or running."""
    IDLE = "idle"
    """Games have been played and none is waiting."""


@dataclass(frozen=True)
class GameCounts:
    """How many of an Experiment's Games are in each Game status."""

    queued: int = 0
    running: int = 0
    finished: int = 0
    aborted: int = 0

    @property
    def total(self) -> int:
        return self.queued + self.running + self.finished + self.aborted

    @property
    def status(self) -> ExperimentStatus:
        if self.queued or self.running:
            return ExperimentStatus.ACTIVE
        return ExperimentStatus.IDLE if self.total else ExperimentStatus.NEW


NO_GAMES = GameCounts()
"""The counts of an Experiment no Game has been queued in."""
