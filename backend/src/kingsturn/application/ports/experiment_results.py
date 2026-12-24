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
    """An Agent included in the Experiment, by id and name, with the Model it plays with."""

    id: UUID
    name: str
    model: str


@dataclass(frozen=True)
class FinishedGame:
    """A finished Game: who played whom, from which position, its result and any Forfeit."""

    white_agent_id: UUID
    black_agent_id: UUID
    start_fen: str
    result: str
    forfeit_reason: str | None


@dataclass(frozen=True)
class MoveNumberPlay:
    """An Agent's Turns on one move number (of the position before the Turn) and the Illegal move
    attempts made in them."""

    move_number: int
    turns: int
    illegal_move_attempts: int


@dataclass(frozen=True)
class AgentPlay:
    """One Agent's Turns in the finished Games, summed.

    ``tool_calls_by_tool`` counts its tool calls by the name the Model called, Malformed ones too
    (a name no Tool has shows what the Model reached for); it leaves out skipped calls, which
    reached no Tool. ``tool_sequences`` counts its Turns by the names of their tool calls in order,
    by the same rule; a Turn without a tool call is not in it. ``latency_ms`` is the sum of its
    model calls' latency, and ``cost_usd`` their cost: ``None`` if any call has no price.
    ``by_move_number`` splits its Turns by move number, lowest first, each move number it played.
    """

    turns: int
    moves: int
    illegal_move_attempts: int
    malformed_tool_calls: int
    tool_calls_by_tool: Mapping[str, int]
    tool_sequences: Mapping[tuple[str, ...], int]
    latency_ms: int
    cost_usd: Decimal | None
    by_move_number: tuple[MoveNumberPlay, ...]

    @property
    def tool_calls(self) -> int:
        """All its tool calls but the skipped ones."""
        return sum(self.tool_calls_by_tool.values())


NO_PLAY = AgentPlay(
    turns=0,
    moves=0,
    illegal_move_attempts=0,
    malformed_tool_calls=0,
    tool_calls_by_tool={},
    tool_sequences={},
    latency_ms=0,
    cost_usd=Decimal(0),
    by_move_number=(),
)
"""The play of an Agent without a Turn in a finished Game."""


@dataclass(frozen=True)
class JudgedMove:
    """One judged Move of an Agent: the position before it and its Accuracy (0-100)."""

    agent_id: UUID
    fen_before: str
    accuracy: float


@dataclass(frozen=True)
class ResultsInputs:
    """Everything an Experiment's results are computed from.

    ``agents`` are the Experiment's Agents, plus any other Agent that played one of ``games``:
    every player of a Game is rated. ``games`` are the finished Games in queue order. ``play`` has
    an entry for each Agent with a Turn in them; ``move_quality`` for each Agent with a judged Move
    in the oldest Evaluation set of each finished Game (decided 2026-12-09, #31: every Game is
    judged under the settings the worker used, Referee settings v1).
    ``games_awaiting_evaluation`` counts the finished Games with no Evaluation set yet: the worker
    evaluates a Game just after it finishes. ``judged_moves`` are the same judged Moves one by one,
    for the per-phase Accuracy (#32).
    """

    agents: tuple[ExperimentAgent, ...]
    games: tuple[FinishedGame, ...]
    play: Mapping[UUID, AgentPlay]
    move_quality: Mapping[UUID, MoveQualityTotals]
    games_awaiting_evaluation: int
    judged_moves: tuple[JudgedMove, ...]


class ResultsRepository(Protocol):
    """Reads what an Experiment's results are computed from."""

    def results_inputs(self, experiment_id: UUID) -> ResultsInputs | None:
        """The Experiment's Agents, finished Games and per-Agent sums; ``None`` if it does not
        exist."""
        ...
