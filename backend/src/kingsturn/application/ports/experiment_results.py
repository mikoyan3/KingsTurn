"""Persistence port for an Experiment's results (#31, product design §5).

What the leaderboard is computed from, already summed per Agent by the database. Only finished
Games count: an Aborted Game has no result and is not counted in Experiment results (ADR-0016).
"""

from collections.abc import Mapping
from dataclasses import dataclass
from decimal import Decimal
from typing import Protocol
from uuid import UUID

from kingsturn.domain.move_quality import MoveQualityTotals


@dataclass(frozen=True)
class ExperimentAgent:
    """An Agent included in the Experiment, by id and name."""

    id: UUID
    name: str


@dataclass(frozen=True)
class FinishedGame:
    """A finished Game: who played whom, from which position, its result and any Forfeit."""

    white_agent_id: UUID
    black_agent_id: UUID
    start_fen: str
    result: str
    forfeit_reason: str | None


@dataclass(frozen=True)
class AgentPlay:
    """One Agent's Turns in the finished Games, summed.

    ``tool_calls`` leaves out skipped calls, which reached no Tool. ``latency_ms`` is the sum of
    its model calls' latency, and ``cost_usd`` their cost: ``None`` if any call has no price.
    """

    turns: int
    moves: int
    illegal_move_attempts: int
    malformed_tool_calls: int
    tool_calls: int
    latency_ms: int
    cost_usd: Decimal | None


NO_PLAY = AgentPlay(
    turns=0,
    moves=0,
    illegal_move_attempts=0,
    malformed_tool_calls=0,
    tool_calls=0,
    latency_ms=0,
    cost_usd=Decimal(0),
)
"""The play of an Agent without a Turn in a finished Game."""


@dataclass(frozen=True)
class ResultsInputs:
    """Everything an Experiment's results are computed from.

    ``games`` are the finished Games in queue order. ``play`` has an entry for each Agent with a
    Turn in them; ``move_quality`` for each Agent with a judged Move in the oldest Evaluation set of
    each finished Game (decided 2026-12-09, #31: every Game is judged under the settings the worker
    used, Referee settings v1). ``games_awaiting_evaluation`` counts the finished Games with no
    Evaluation set yet: the worker evaluates a Game just after it finishes.
    """

    agents: tuple[ExperimentAgent, ...]
    games: tuple[FinishedGame, ...]
    play: Mapping[UUID, AgentPlay]
    move_quality: Mapping[UUID, MoveQualityTotals]
    games_awaiting_evaluation: int


class ResultsRepository(Protocol):
    """Reads what an Experiment's results are computed from."""

    def results_inputs(self, experiment_id: UUID) -> ResultsInputs | None:
        """The Experiment's Agents, finished Games and per-Agent sums; ``None`` if it does not
        exist."""
        ...
