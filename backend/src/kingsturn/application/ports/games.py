"""Persistence ports for configuration (Experiments, Agents) and played Games."""

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol
from uuid import UUID

from kingsturn.domain.chess_rules import GameOutcome
from kingsturn.domain.harness import Agent
from kingsturn.domain.turns import TurnRecord


class ConfigurationRepository(Protocol):
    """Reads the Experiments and Agents a Game is set up from."""

    def get_agent(self, agent_id: UUID) -> Agent | None:
        """The Agent with its Harness version, or ``None``."""
        ...

    def experiment_agent_ids(self, experiment_id: UUID) -> frozenset[UUID] | None:
        """The Agents included in an Experiment, or ``None`` if there is no such Experiment."""
        ...


@dataclass(frozen=True)
class ClaimedGame:
    """A queued Game a worker has taken: who plays whom, from which position."""

    game_id: UUID
    experiment_id: UUID
    white: Agent
    black: Agent
    start_fen: str


class GameRepository(Protocol):
    """Stores a Game through its life: queued, running (one Turn at a time), finished or aborted."""

    def queue_game(
        self,
        *,
        experiment_id: UUID,
        white: Agent,
        black: Agent,
        start_fen: str,
        queued_at: datetime,
    ) -> UUID:
        """Record a new queued Game, waiting for a worker, and return its id."""
        ...

    def claim_next_queued(self, *, claimed_at: datetime) -> ClaimedGame | None:
        """Take the oldest queued Game and mark it running, or ``None`` if none is waiting.

        Atomic: two callers, in one process or many, never receive the same Game.
        """
        ...

    def create_game(
        self,
        *,
        experiment_id: UUID,
        white: Agent,
        black: Agent,
        start_fen: str,
        started_at: datetime,
    ) -> UUID:
        """Record a new running Game and return its id."""
        ...

    def add_turn(self, game_id: UUID, turn: TurnRecord) -> None:
        """Store one Turn with its model calls, tool calls and infrastructure events."""
        ...

    def finish_game(
        self,
        game_id: UUID,
        outcome: GameOutcome,
        *,
        forfeit_reason: str | None,
        pgn: str,
        finished_at: datetime,
    ) -> None:
        """Record the result of a Game that ended by the rules or by a Forfeit."""
        ...

    def abort_game(self, game_id: UUID, *, pgn: str, finished_at: datetime) -> None:
        """Record a Game that ended without a result because of an infrastructure failure."""
        ...
