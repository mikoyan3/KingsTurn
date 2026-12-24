"""Persistence ports for configuration (Experiments, Agents) and played Games."""

from collections.abc import Collection, Sequence
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Protocol
from uuid import UUID

from kingsturn.application.game_read_model import GameReadModel
from kingsturn.domain.experiments import NO_GAMES, GameCounts
from kingsturn.domain.games import GameEnding, GameSeats, GameStatus
from kingsturn.domain.harness import Agent
from kingsturn.domain.opening_suite import DEFAULT_OPENING_SUITE
from kingsturn.domain.spending import DEFAULT_EXPERIMENT_SPENDING_CAP_USD
from kingsturn.domain.turns import ForfeitReason, TurnOutcome, TurnRecord


@dataclass(frozen=True)
class ExperimentReadModel:
    """An Experiment as read: its id, name, Opening suite and Agents, with their Harness versions.

    The Agents are domain values (``domain/harness.py``), in the order the database returns them.
    ``opening_suite`` is the version of the Opening suite its Game pairs start from (#26), and
    ``spending_cap_usd`` its Spending cap (#27). ``games`` counts its Games by status and
    ``spend_usd`` is what their priced model calls cost so far (#30).
    """

    id: UUID
    name: str
    agents: tuple[Agent, ...]
    opening_suite: str = DEFAULT_OPENING_SUITE
    spending_cap_usd: Decimal = DEFAULT_EXPERIMENT_SPENDING_CAP_USD
    games: GameCounts = NO_GAMES
    spend_usd: Decimal = Decimal(0)


class ConfigurationRepository(Protocol):
    """Reads the Experiments and Agents a Game is set up from."""

    def get_agent(self, agent_id: UUID) -> Agent | None:
        """The Agent with its Harness version, or ``None``."""
        ...

    def get_experiment(self, experiment_id: UUID) -> ExperimentReadModel | None:
        """The Experiment with its Agents, or ``None``."""
        ...

    def list_experiments(
        self, *, after: UUID | None = None, limit: int | None = None
    ) -> list[ExperimentReadModel]:
        """The Experiments with their Agents, oldest first: a page of them (``ports/pages.py``).

        Raises ``UnknownCursor`` if ``after`` names no Experiment.
        """
        ...

    def experiment_agent_ids(self, experiment_id: UUID) -> frozenset[UUID] | None:
        """The Agents included in an Experiment, or ``None`` if there is no such Experiment."""
        ...


class NoSuchGame(LookupError):
    """There is no Game with this id."""


MAX_IDEMPOTENCY_KEY_CHARS = 255
"""The longest key accepted and stored; a UUID, which the web app sends, is 36 characters."""


@dataclass(frozen=True)
class IdempotencyKey:
    """A client's key for one queueing request, and that request's fingerprint (#166, ADR-0031).

    ``fingerprint`` says what was asked (which Experiment, Agents, how many pairs); a key may only
    ever be sent again with the same fingerprint.
    """

    key: str
    fingerprint: str


class IdempotencyKeyReused(Exception):
    """The idempotency key was first sent with a different request; nothing was queued."""

    def __init__(self, key: str) -> None:
        super().__init__(f"The idempotency key {key!r} was first sent with a different request.")
        self.key = key


class GameNoLongerRunning(Exception):
    """The Game was closed (aborted by the stale-Game sweep, #68) while this process plays it.

    Raised by the repository's writes instead of changing a Game that is no longer ``running``.
    The player must stop at once and not try to close the Game itself.
    """

    def __init__(self, game_id: UUID) -> None:
        super().__init__(f"Game {game_id} is no longer running")
        self.game_id = game_id


@dataclass(frozen=True, kw_only=True)
class ClaimedGame(GameSeats):
    """A queued Game a worker has taken: its id and its seats (who plays whom, from where)."""

    game_id: UUID


@dataclass(frozen=True, kw_only=True)
class RunningGame(GameSeats):
    """A Game stored as ``running``, with its seats and what was stored of it (#68, #100).

    ``moves_uci`` are the moves of its stored Turns that ended in a move. ``last_outcome`` is how
    its last stored Turn ended (``None`` if it has none), and ``last_forfeit_reason`` the reason
    when that Turn was a Forfeit: a Forfeit stored before its Game was closed means the rules have
    already decided the Game (ADR-0010). ``turn_in_progress`` is the full record of the Turn that
    was under way, as last saved (#131). It is ``None`` if none was saved since the last stored
    Turn, or if it was saved by a release that kept only the viewer's part.
    """

    game_id: UUID
    moves_uci: tuple[str, ...]
    last_outcome: TurnOutcome | None
    last_forfeit_reason: ForfeitReason | None
    turn_in_progress: TurnRecord | None = None


@dataclass(frozen=True)
class RunningGameSummary:
    """The running Game as the queue status names it: its id and who plays it."""

    game_id: UUID
    white_name: str
    black_name: str


@dataclass(frozen=True)
class QueueStatus:
    """The Game queue at a glance (#26, product design §3).

    ``running`` is the Game being played (``None`` if none), ``queued`` how many wait, and
    ``spend_usd`` the sum of every priced model call stored so far, across all Games (unpriced
    calls add nothing; the Turn in progress is not yet stored). ``stop_requested`` says the worker
    claims no further Game once the running one is over.
    """

    running: RunningGameSummary | None
    queued: int
    spend_usd: Decimal
    stop_requested: bool


class GameRepository(Protocol):
    """Stores a Game through its life: queued, running (one Turn at a time), finished or aborted.

    ``application/game_queue.py`` queues Games; every other write below is called only by the Game
    lifecycle module (``application/game_lifecycle.py``).
    """

    def queue_games(
        self,
        games: Sequence[GameSeats],
        *,
        queued_at: datetime,
        idempotency: IdempotencyKey | None = None,
    ) -> list[UUID]:
        """Record queued Games in one transaction and return their ids, in the order given.

        Workers claim them in that order (#26), after every Game queued before them.

        With ``idempotency`` (#166, ADR-0031), the key is stored with the ids in the same
        transaction. If the key is already stored, nothing is queued and the ids it first queued
        are returned; if it was stored with another fingerprint, ``IdempotencyKeyReused`` is
        raised. Two calls with one key at the same time queue once: the second waits for the first.
        """
        ...

    def claim_next_queued(self, *, claimed_at: datetime) -> ClaimedGame | None:
        """Take the oldest queued Game and mark it running, or ``None`` if none is waiting.

        Oldest by queue time; Games queued at the same time are taken in the order they were
        queued (#26).

        Atomic: two callers, in one process or many, never receive the same Game. This is the only
        way a Game starts (ADR-0019).
        """
        ...

    def add_turn(self, game_id: UUID, turn: TurnRecord) -> None:
        """Store one Turn with its model calls, tool calls and infrastructure events.

        Raises ``GameNoLongerRunning`` (and stores nothing) if the Game is not ``running``.
        """
        ...

    def save_turn_in_progress(self, game_id: UUID, turn: TurnRecord) -> None:
        """Replace the stored view of the Turn being played with ``turn`` as it stands (#123).

        What ``read_game`` serves as the Turn in progress; ``running_games`` hands the stale-Game
        sweep the whole record (#131). ``add_turn`` and ``close_game`` remove it in their own
        transaction. Does nothing if the Game is not ``running``: the next ``add_turn`` reports the
        closed Game.
        """
        ...

    def close_game(
        self,
        game_id: UUID,
        ending: GameEnding,
        *,
        pgn: str,
        finished_at: datetime,
    ) -> None:
        """Close a ``running`` Game for the reason ``ending`` (#104, ADR-0010, ADR-0016).

        A ``DecidedEnding`` finishes it with its result. An ``AbortedEnding`` aborts it, storing the
        Turn or adding the event it carries, in the same transaction. Raises ``GameNoLongerRunning``
        (and changes nothing) if the Game is not ``running``.
        """
        ...

    def running_games(self) -> list[RunningGame]:
        """Every Game stored as ``running``, oldest first (for the stale-Game sweep, #68)."""
        ...

    def game_status(self, game_id: UUID) -> GameStatus | None:
        """The Game's status, or ``None`` if there is no such Game.

        The light existence check: it reads no Turn, unlike ``read_game``.
        """
        ...

    def read_game(self, game_id: UUID) -> GameReadModel | None:
        """A Game with its Agents, result, PGN and every stored Turn with its trace, or ``None``.

        The read model (CONTEXT.md: Game read model): what the HTTP API serves and the Export
        bundle are built from. A running Game reads with the Turns stored so far (#105).
        """
        ...


class GameQueue(Protocol):
    """The Game queue's controls and status (#26): what the status line shows and changes.

    Stored, not held in memory, so it holds whichever process runs the worker (ADR-0019).
    """

    def queue_status(self) -> QueueStatus:
        """The running Game, the number queued, the spend so far and the stop request."""
        ...

    def stop_requested(self) -> bool:
        """Whether the worker should claim no further Game."""
        ...

    def stop_after_current(self) -> None:
        """Ask the worker to finish the running Game, if any, and then claim none. Idempotent."""
        ...

    def resume(self) -> None:
        """Let the worker claim queued Games again, and end a runner pause. Idempotent."""
        ...

    def pause_runner(self, until: datetime) -> None:
        """Start no Game runner job for queued Games before ``until`` (#35).

        Only the Game runner job's trigger reads this: a worker that is already running, such as the
        API's in-process one, checks the Spending caps itself at every poll.
        """
        ...

    def next_queued(self) -> GameSeats | None:
        """The seats of the Game the next claim would take, without claiming it (#27).

        What the Spending caps are checked against before the worker claims (ADR-0019 order).
        """
        ...


class SpendRepository(Protocol):
    """The spend so far, read from the stored model calls (#27): what the Spending caps check."""

    def spend_usd(self, experiment_id: UUID | None = None) -> Decimal:
        """USD of every priced model call stored in the Experiment's Games, or in all Games (#27).

        Unpriced calls add nothing; the Turn being played is not yet stored, so not counted.
        """
        ...

    def measured_cost_per_turn(self, agent_ids: Collection[UUID]) -> dict[UUID, Decimal]:
        """Each Agent's mean USD per stored Turn, over its Turns whose model calls are all priced.

        A Turn with no model call, or with an unpriced one, is not measured. An Agent with no
        measured Turn is left out (#27: the per-Game estimate then assumes a typical Turn).
        """
        ...
