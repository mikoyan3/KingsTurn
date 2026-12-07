"""An in-memory ``GameRepository``: test support, never shipped (#97).

It mirrors the observable behaviour of the PostgreSQL adapter: claims take the oldest queued Game
first (ties broken by id, as the SQL ``ORDER BY`` does), every write to a Game that is not
``running`` raises ``GameNoLongerRunning`` and stores nothing, and the orphan sweep's port call is
idempotent. ``test_game_repository_contract.py`` runs against both adapters and is what shows the
mirror holds. PostgreSQL-only guarantees (SKIP LOCKED, row locks) are not modelled here.

``load_game`` and ``all_games`` are the test-side reads, as on the PostgreSQL adapter. They return
copies, so a test comparing a Game before and after a write sees the state at each read.
"""

import copy
import threading
from dataclasses import dataclass, field
from datetime import datetime
from uuid import UUID, uuid4

from kingsturn.application.ports.games import ClaimedGame, GameNoLongerRunning, RunningGame
from kingsturn.domain.chess_rules import GameOutcome
from kingsturn.domain.games import GameStatus
from kingsturn.domain.harness import Agent
from kingsturn.domain.turns import ForfeitReason, InfrastructureEvent, TurnOutcome, TurnRecord


@dataclass
class StoredGame:
    """A Game as stored, with the attributes the PostgreSQL ``GameRow`` offers to tests."""

    id: UUID
    experiment_id: UUID
    white: Agent
    black: Agent
    start_fen: str
    status: GameStatus
    started_at: datetime
    result: str | None = None
    termination: str | None = None
    forfeit_reason: str | None = None
    pgn: str | None = None
    finished_at: datetime | None = None
    turns: list[TurnRecord] = field(default_factory=list)


class InMemoryGameRepository:
    """Games held in a dictionary. One lock makes each method one atomic step."""

    def __init__(self) -> None:
        self._games: dict[UUID, StoredGame] = {}
        self._lock = threading.RLock()

    # --- the port ----------------------------------------------------------------------------

    def queue_game(
        self,
        *,
        experiment_id: UUID,
        white: Agent,
        black: Agent,
        start_fen: str,
        queued_at: datetime,
    ) -> UUID:
        return self._insert(experiment_id, white, black, start_fen, GameStatus.QUEUED, queued_at)

    def claim_next_queued(self, *, claimed_at: datetime) -> ClaimedGame | None:
        with self._lock:
            queued = self._in_order(GameStatus.QUEUED)
            if not queued:
                return None
            game = queued[0]
            game.status = GameStatus.RUNNING
            game.started_at = claimed_at
            return ClaimedGame(
                game_id=game.id,
                experiment_id=game.experiment_id,
                white=game.white,
                black=game.black,
                start_fen=game.start_fen,
            )

    def create_game(
        self,
        *,
        experiment_id: UUID,
        white: Agent,
        black: Agent,
        start_fen: str,
        started_at: datetime,
    ) -> UUID:
        return self._insert(experiment_id, white, black, start_fen, GameStatus.RUNNING, started_at)

    def add_turn(self, game_id: UUID, turn: TurnRecord) -> None:
        with self._lock:
            game = self._running(game_id)
            game.turns.append(copy.deepcopy(turn))

    def finish_game(
        self,
        game_id: UUID,
        outcome: GameOutcome,
        *,
        forfeit_reason: str | None,
        pgn: str,
        finished_at: datetime,
    ) -> None:
        with self._lock:
            game = self._running(game_id)
            game.status = GameStatus.FINISHED
            game.result = outcome.result
            game.termination = str(outcome.termination)
            game.forfeit_reason = forfeit_reason
            game.pgn = pgn
            game.finished_at = finished_at

    def abort_game(self, game_id: UUID, *, pgn: str, finished_at: datetime) -> None:
        with self._lock:
            game = self._running(game_id)
            game.status = GameStatus.ABORTED
            game.pgn = pgn
            game.finished_at = finished_at

    def running_games(self) -> list[RunningGame]:
        with self._lock:
            return [self._running_game(game) for game in self._in_order(GameStatus.RUNNING)]

    def abort_orphaned_game(
        self,
        game_id: UUID,
        *,
        interrupted_turn: TurnRecord | None,
        event: InfrastructureEvent,
        pgn: str,
        finished_at: datetime,
    ) -> bool:
        with self._lock:
            game = self._games[game_id]
            if game.status != GameStatus.RUNNING:
                return False
            if interrupted_turn is not None:
                game.turns.append(copy.deepcopy(interrupted_turn))
            else:
                last_turn = self._by_ply(game)[-1]
                last_turn.infrastructure_events.append(copy.deepcopy(event))
            game.status = GameStatus.ABORTED
            game.pgn = pgn
            game.finished_at = finished_at
            return True

    # --- test-side reads ---------------------------------------------------------------------

    def load_game(self, game_id: UUID) -> StoredGame | None:
        with self._lock:
            game = self._games.get(game_id)
            return None if game is None else self._snapshot(game)

    def all_games(self) -> list[StoredGame]:
        """Every stored Game, oldest first (by its start time, then id)."""
        with self._lock:
            ordered = sorted(self._games.values(), key=lambda g: (g.started_at, g.id))
            return [self._snapshot(game) for game in ordered]

    # --- helpers -----------------------------------------------------------------------------

    def _insert(
        self,
        experiment_id: UUID,
        white: Agent,
        black: Agent,
        start_fen: str,
        status: GameStatus,
        started_at: datetime,
    ) -> UUID:
        game_id = uuid4()
        with self._lock:
            self._games[game_id] = StoredGame(
                id=game_id,
                experiment_id=experiment_id,
                white=white,
                black=black,
                start_fen=start_fen,
                status=status,
                started_at=started_at,
            )
        return game_id

    def _running(self, game_id: UUID) -> StoredGame:
        """The Game, if it is ``running``; otherwise the refusal every write gets."""
        game = self._games[game_id]
        if game.status != GameStatus.RUNNING:
            raise GameNoLongerRunning(game_id)
        return game

    def _in_order(self, status: GameStatus) -> list[StoredGame]:
        """Games with ``status``, oldest first, ties broken by id (the SQL ``ORDER BY``)."""
        games = [game for game in self._games.values() if game.status == status]
        return sorted(games, key=lambda g: (g.started_at, g.id))

    def _running_game(self, game: StoredGame) -> RunningGame:
        last = self._by_ply(game)[-1] if game.turns else None
        return RunningGame(
            game_id=game.id,
            experiment_id=game.experiment_id,
            white=game.white,
            black=game.black,
            start_fen=game.start_fen,
            moves_uci=tuple(t.move_uci for t in self._by_ply(game) if t.move_uci),
            last_outcome=None if last is None else TurnOutcome(last.outcome),
            last_forfeit_reason=None
            if last is None or last.forfeit_reason is None
            else ForfeitReason(last.forfeit_reason),
        )

    @staticmethod
    def _by_ply(game: StoredGame) -> list[TurnRecord]:
        return sorted(game.turns, key=lambda t: t.ply)

    def _snapshot(self, game: StoredGame) -> StoredGame:
        copied = copy.deepcopy(game)
        copied.turns = self._by_ply(copied)
        return copied
