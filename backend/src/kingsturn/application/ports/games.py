"""Persistence ports for configuration (Experiments, Agents) and played Games."""

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol
from uuid import UUID

from kingsturn.domain.chess_rules import GameOutcome
from kingsturn.domain.harness import Agent
from kingsturn.domain.turns import ForfeitReason, InfrastructureEvent, TurnOutcome, TurnRecord


class ConfigurationRepository(Protocol):
    """Reads the Experiments and Agents a Game is set up from."""

    def get_agent(self, agent_id: UUID) -> Agent | None:
        """The Agent with its Harness version, or ``None``."""
        ...

    def experiment_agent_ids(self, experiment_id: UUID) -> frozenset[UUID] | None:
        """The Agents included in an Experiment, or ``None`` if there is no such Experiment."""
        ...


class GameNoLongerRunning(Exception):  # noqa: N818 - domain wording, not an error of this worker
    """The Game was closed (aborted by the stale-Game sweep, #68) while this process plays it.

    Raised by the repository's writes instead of changing a Game that is no longer ``running``.
    The player must stop at once and not try to close the Game itself.
    """

    def __init__(self, game_id: UUID) -> None:
        super().__init__(f"Game {game_id} is no longer running")
        self.game_id = game_id


@dataclass(frozen=True)
class ClaimedGame:
    """A queued Game a worker has taken: who plays whom, from which position."""

    game_id: UUID
    experiment_id: UUID
    white: Agent
    black: Agent
    start_fen: str


@dataclass(frozen=True)
class RunningGame:
    """A Game stored as ``running``, with what was stored of it: enough to close it (#68, #100).

    ``moves_uci`` are the moves of its stored Turns that ended in a move. ``last_outcome`` is how
    its last stored Turn ended (``None`` if it has none), and ``last_forfeit_reason`` the reason
    when that Turn was a Forfeit: a Forfeit stored before its Game was closed means the rules have
    already decided the Game (ADR-0010).
    """

    game_id: UUID
    experiment_id: UUID
    white: Agent
    black: Agent
    start_fen: str
    moves_uci: tuple[str, ...]
    last_outcome: TurnOutcome | None
    last_forfeit_reason: ForfeitReason | None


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
        """Store one Turn with its model calls, tool calls and infrastructure events.

        Raises ``GameNoLongerRunning`` (and stores nothing) if the Game is not ``running``.
        """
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
        """Record the result of a Game that ended by the rules or by a Forfeit.

        Raises ``GameNoLongerRunning`` (and changes nothing) if the Game is not ``running``.
        """
        ...

    def abort_game(self, game_id: UUID, *, pgn: str, finished_at: datetime) -> None:
        """Record a Game that ended without a result because of an infrastructure failure.

        Raises ``GameNoLongerRunning`` (and changes nothing) if the Game is not ``running``.
        """
        ...

    def running_games(self) -> list[RunningGame]:
        """Every Game stored as ``running``, oldest first (for the stale-Game sweep, #68)."""
        ...

    def abort_orphaned_game(
        self,
        game_id: UUID,
        *,
        interrupted_turn: TurnRecord | None,
        event: InfrastructureEvent,
        pgn: str,
        finished_at: datetime,
    ) -> bool:
        """Abort a Game still ``running`` whose player is gone, in one transaction (#68).

        Stores ``interrupted_turn`` (the Turn that was under way, ended as aborted) when given;
        otherwise ``event`` is added to the Game's last stored Turn. Returns ``False`` and changes
        nothing if the Game is no longer ``running`` (the sweep is idempotent).
        """
        ...
