"""Persistence port for making Experiments and reading their Games (#30)."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Protocol
from uuid import UUID

from kingsturn.application.ports.games import ExperimentReadModel
from kingsturn.domain.games import GameStatus
from kingsturn.domain.harness import Agent


@dataclass(frozen=True)
class AgentChoice:
    """One Agent of a new Experiment, picked as a Model x Harness version pair."""

    model: str
    harness_version_id: UUID


@dataclass(frozen=True)
class NewExperiment:
    """An Experiment to store, already checked by ``application/experiments.py``."""

    id: UUID
    name: str
    created_at: datetime
    opening_suite: str
    spending_cap_usd: Decimal
    agents: tuple[AgentChoice, ...]


@dataclass(frozen=True)
class GameSummary:
    """One Game of an Experiment as its Games list shows it (#30)."""

    id: UUID
    white_agent_id: UUID
    white_agent_name: str
    white_agent_model: str
    black_agent_id: UUID
    black_agent_name: str
    black_agent_model: str
    status: GameStatus
    result: str | None
    termination: str | None


@dataclass(frozen=True)
class GameJudgement:
    """What the Referee made of a whole Game, from its oldest Evaluation set (#217)."""

    white_accuracy: float | None
    """The mean Accuracy of White's Moves; ``None`` if it made none. ``black_accuracy`` alike."""
    black_accuracy: float | None
    winning_chances: tuple[float, ...]
    """White's Winning chances after each Move, in order, to four decimals."""


@dataclass(frozen=True)
class GameDetails:
    """One Game of an Experiment as a mini match shows it (#217)."""

    summary: GameSummary
    fen: str
    """The position after its last stored Move; the starting position before the first."""
    forfeit_reason: str | None
    pair: int | None
    """The number of its Game pair (``domain.games.game_pair_numbers``)."""
    judgement: GameJudgement | None
    """``None`` until the Game has an Evaluation set."""


class NoSuchExperiment(LookupError):
    """No Experiment has this id."""


class ExperimentNameTaken(Exception):
    """Another Experiment already has this name."""

    def __init__(self, name: str) -> None:
        super().__init__(f"An Experiment named {name!r} already exists")


class ExperimentRepository(Protocol):
    """Stores new Experiments, with the Agents they include."""

    def add_experiment(self, experiment: NewExperiment) -> ExperimentReadModel:
        """Store the Experiment, reusing or creating one Agent per Model x Harness version pair.

        A pair that already has an Agent reuses it; a new pair creates exactly one, named by
        ``domain.harness.agent_name``. All of it is one transaction. Raises
        ``ExperimentNameTaken``, ``UnknownHarnessVersion``, and ``InvalidExperiment`` if a new
        Agent's name would be too long.
        """
        ...

    def agents_for(self, choices: Sequence[AgentChoice]) -> tuple[Agent, ...]:
        """The Agents these pairs would be played by, storing nothing: each pair's Agent if it
        has one, else an unsaved Agent with a fresh id and the name it would be given.

        Raises ``UnknownHarnessVersion``, and ``InvalidExperiment`` if a new Agent's name would be
        too long.
        """
        ...

    def list_games(self, experiment_id: UUID) -> list[GameSummary] | None:
        """The Experiment's Games in the order the worker plays them. ``None`` if there is no such
        Experiment.
        """
        ...

    def list_game_details(
        self, experiment_id: UUID, *, after: UUID | None = None, limit: int | None = None
    ) -> list[GameDetails] | None:
        """The same Games in detail, a page of them (``ports/pages.py``).

        Raises ``UnknownCursor`` if ``after`` names no Game of the Experiment.
        """
        ...

    def latest_finished_game(self) -> GameSummary | None:
        """The most recently finished Game over all Experiments, or ``None`` (#214).

        An aborted Game has no result, so it does not count.
        """
        ...
