"""An in-memory ``GameRepository``: test support, never shipped (#97).

The Game, Game queue, spend and Evaluation ports are one class, and so one long module, because
they all answer from the same stored Games under one lock.

It mirrors the observable behaviour of the PostgreSQL adapter: claims take the oldest queued Game
first (ties broken by the order they were queued, as the SQL ``ORDER BY`` does), and every write
to a Game that is not ``running`` raises ``GameNoLongerRunning`` and stores nothing.
``test_game_repository_contract.py`` runs against both adapters and is what shows the mirror holds.
PostgreSQL-only guarantees (SKIP LOCKED, row locks, NUL replacement) are not modelled here.

``read_game`` is the port's read (the Game read model). ``all_games`` is a test-side read of the
stored Games, as ``StoredGame``. Both return copies, so a test comparing a Game before and after a
write sees the state at each read.
"""

import copy
import itertools
import threading
from collections.abc import Collection, Sequence
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal
from uuid import UUID, uuid4

from kingsturn.adapters.providers.reply_texts import reply_texts
from kingsturn.application.game_read_model import (
    GameReadModel,
    InfrastructureEventReadModel,
    ModelCallReadModel,
    ToolCallReadModel,
    TurnInProgressReadModel,
    TurnReadModel,
)
from kingsturn.application.ports.games import (
    ClaimedGame,
    GameNoLongerRunning,
    IdempotencyKey,
    IdempotencyKeyReused,
    QueueStatus,
    RunningGame,
    RunningGameSummary,
)
from kingsturn.application.ports.pages import UnknownCursor
from kingsturn.domain.chess_rules import Termination
from kingsturn.domain.evaluations import EvaluationSet
from kingsturn.domain.games import DecidedEnding, GameEnding, GameSeats, GameStatus
from kingsturn.domain.harness import Agent, ToolCallProtocol
from kingsturn.domain.turns import (
    ForfeitReason,
    InfrastructureEvent,
    ModelCallRecord,
    TurnRecord,
)


@dataclass(slots=True)
class StoredGame:
    """A Game as stored, with the attributes the PostgreSQL ``GameRow`` offers to tests."""

    id: UUID
    experiment_id: UUID
    white: Agent
    black: Agent
    start_fen: str
    status: GameStatus
    started_at: datetime
    queue_number: int = 0
    seed: int | None = None
    result: str | None = None
    termination: str | None = None
    forfeit_reason: str | None = None
    pgn: str | None = None
    finished_at: datetime | None = None
    turns: list[TurnRecord] = field(default_factory=list)
    turn_in_progress: TurnRecord | None = None


class InMemoryGameRepository:
    """Games held in a dictionary. One lock makes each method one atomic step."""

    def __init__(self) -> None:
        self._games: dict[UUID, StoredGame] = {}
        self._evaluations: dict[UUID, list[EvaluationSet]] = {}
        self._lock = threading.RLock()
        self._queue_numbers = itertools.count(1)
        self._stop_requested = False
        self.runner_paused_until: datetime | None = None
        self._idempotency_keys: dict[str, tuple[str, list[UUID]]] = {}

    # --- the port ----------------------------------------------------------------------------

    def queue_games(
        self,
        games: Sequence[GameSeats],
        *,
        queued_at: datetime,
        idempotency: IdempotencyKey | None = None,
    ) -> list[UUID]:
        with self._lock:
            if idempotency is not None and idempotency.key in self._idempotency_keys:
                fingerprint, earlier = self._idempotency_keys[idempotency.key]
                if fingerprint != idempotency.fingerprint:
                    raise IdempotencyKeyReused(idempotency.key)
                return list(earlier)
            ids = [
                self._insert(
                    seats.experiment_id,
                    seats.white,
                    seats.black,
                    seats.start_fen,
                    queued_at,
                    seed=seats.seed,
                )
                for seats in games
            ]
            if idempotency is not None:
                self._idempotency_keys[idempotency.key] = (idempotency.fingerprint, ids)
            return list(ids)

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
                seed=game.seed,
            )

    def add_turn(self, game_id: UUID, turn: TurnRecord) -> None:
        with self._lock:
            game = self._running(game_id)
            game.turns.append(copy.deepcopy(turn))
            game.turn_in_progress = None

    def save_turn_in_progress(self, game_id: UUID, turn: TurnRecord) -> None:
        with self._lock:
            game = self._games[game_id]
            if game.status == GameStatus.RUNNING:
                game.turn_in_progress = copy.deepcopy(turn)

    def close_game(
        self,
        game_id: UUID,
        ending: GameEnding,
        *,
        pgn: str,
        finished_at: datetime,
    ) -> None:
        with self._lock:
            game = self._running(game_id)
            if isinstance(ending, DecidedEnding):
                game.status = GameStatus.FINISHED
                game.result = str(ending.outcome.result)
                game.termination = str(ending.outcome.termination)
                game.forfeit_reason = (
                    None if ending.forfeit_reason is None else str(ending.forfeit_reason)
                )
            else:
                if ending.turn is not None:
                    game.turns.append(copy.deepcopy(ending.turn))
                elif ending.event is not None:
                    self._by_ply(game)[-1].infrastructure_events.append(copy.deepcopy(ending.event))
                game.status = GameStatus.ABORTED
            game.pgn = pgn
            game.finished_at = finished_at
            game.turn_in_progress = None

    def running_games(self) -> list[RunningGame]:
        with self._lock:
            return [self._running_game(game) for game in self._in_order(GameStatus.RUNNING)]

    def game_status(self, game_id: UUID) -> GameStatus | None:
        with self._lock:
            game = self._games.get(game_id)
            return None if game is None else game.status

    def read_game(self, game_id: UUID) -> GameReadModel | None:
        with self._lock:
            game = self._games.get(game_id)
            return None if game is None else _read_model(self._snapshot(game))

    # --- the Evaluation repository port ------------------------------------------------------

    def add_evaluation(self, game_id: UUID, evaluation: EvaluationSet) -> None:
        with self._lock:
            self._evaluations.setdefault(game_id, []).append(evaluation)

    def evaluations(
        self, game_id: UUID, *, after: UUID | None = None, limit: int | None = None
    ) -> list[EvaluationSet]:
        with self._lock:
            stored = self._evaluations.get(game_id, [])
            ordered = sorted(stored, key=lambda e: (e.evaluated_at, e.id))
            if after is not None:
                ids = [evaluation.id for evaluation in ordered]
                if after not in ids:
                    raise UnknownCursor(after)
                ordered = ordered[ids.index(after) + 1 :]
            return ordered if limit is None else ordered[:limit]

    # --- test-side reads ---------------------------------------------------------------------

    def all_games(self) -> list[StoredGame]:
        """Every stored Game, oldest first (by its start time, then id)."""
        with self._lock:
            ordered = sorted(self._games.values(), key=lambda g: (g.started_at, g.id))
            return [self._snapshot(game) for game in ordered]

    # --- the Game queue (#26) ----------------------------------------------------------------

    def queue_status(self) -> QueueStatus:
        with self._lock:
            running = self._in_order(GameStatus.RUNNING)
            spend = sum(
                (
                    call.cost_usd
                    for game in self._games.values()
                    for turn in game.turns
                    for call in turn.model_calls
                    if call.cost_usd is not None
                ),
                Decimal(0),
            )
            summary = (
                RunningGameSummary(running[0].id, running[0].white.name, running[0].black.name)
                if running
                else None
            )
            return QueueStatus(
                running=summary,
                queued=len(self._in_order(GameStatus.QUEUED)),
                spend_usd=spend,
                stop_requested=self._stop_requested,
            )

    def spend_usd(self, experiment_id: UUID | None = None) -> Decimal:
        with self._lock:
            return sum(
                (
                    call.cost_usd
                    for game in self._games.values()
                    if experiment_id is None or game.experiment_id == experiment_id
                    for turn in game.turns
                    for call in turn.model_calls
                    if call.cost_usd is not None
                ),
                Decimal(0),
            )

    def measured_cost_per_turn(self, agent_ids: Collection[UUID]) -> dict[UUID, Decimal]:
        with self._lock:
            costs: dict[UUID, list[Decimal]] = {}
            for game in self._games.values():
                for turn in game.turns:
                    calls = [call.cost_usd for call in turn.model_calls]
                    if turn.agent_id not in agent_ids or not calls or None in calls:
                        continue
                    costs.setdefault(turn.agent_id, []).append(
                        sum((cost for cost in calls if cost is not None), Decimal(0))
                    )
            return {agent_id: sum(c, Decimal(0)) / len(c) for agent_id, c in costs.items()}

    def next_queued(self) -> GameSeats | None:
        with self._lock:
            queued = self._in_order(GameStatus.QUEUED)
            if not queued:
                return None
            game = queued[0]
            return GameSeats(
                game.experiment_id, game.white, game.black, game.start_fen, seed=game.seed
            )

    def stop_requested(self) -> bool:
        return self._stop_requested

    def stop_after_current(self) -> None:
        self._stop_requested = True

    def resume(self) -> None:
        self._stop_requested = False
        self.runner_paused_until = None

    def pause_runner(self, until: datetime) -> None:
        self.runner_paused_until = until

    # --- helpers -----------------------------------------------------------------------------

    def _insert(
        self,
        experiment_id: UUID,
        white: Agent,
        black: Agent,
        start_fen: str,
        queued_at: datetime,
        seed: int | None = None,
    ) -> UUID:
        game_id = uuid4()
        with self._lock:
            self._games[game_id] = StoredGame(
                id=game_id,
                experiment_id=experiment_id,
                white=white,
                black=black,
                start_fen=start_fen,
                status=GameStatus.QUEUED,
                started_at=queued_at,
                queue_number=next(self._queue_numbers),
                seed=seed,
            )
        return game_id

    def _running(self, game_id: UUID) -> StoredGame:
        """The Game, if it is ``running``; otherwise the refusal every write gets."""
        game = self._games[game_id]
        if game.status != GameStatus.RUNNING:
            raise GameNoLongerRunning(game_id)
        return game

    def _in_order(self, status: GameStatus) -> list[StoredGame]:
        """Games with ``status``, oldest first, ties in queue order (the SQL ``ORDER BY``)."""
        games = [game for game in self._games.values() if game.status == status]
        return sorted(games, key=lambda g: (g.started_at, g.queue_number))

    def _running_game(self, game: StoredGame) -> RunningGame:
        last = self._by_ply(game)[-1] if game.turns else None
        return RunningGame(
            game_id=game.id,
            experiment_id=game.experiment_id,
            white=game.white,
            black=game.black,
            start_fen=game.start_fen,
            moves_uci=tuple(t.move_uci for t in self._by_ply(game) if t.move_uci),
            last_outcome=None if last is None else last.outcome,
            last_forfeit_reason=None
            if last is None or last.forfeit_reason is None
            else ForfeitReason(last.forfeit_reason),
            turn_in_progress=copy.deepcopy(game.turn_in_progress),
        )

    @staticmethod
    def _by_ply(game: StoredGame) -> list[TurnRecord]:
        return sorted(game.turns, key=lambda t: t.ply)

    def _snapshot(self, game: StoredGame) -> StoredGame:
        copied = copy.deepcopy(game)
        copied.turns = self._by_ply(copied)
        return copied


def _read_model(game: StoredGame) -> GameReadModel:
    """The Game read model of a stored Game, as the PostgreSQL adapter reads it back.

    Rows are numbered from 1 in the order they were given and read back in that order. No text is
    NUL-replaced here, so every NUL flag is False (the NUL guarantee is PostgreSQL's, ADR-0017).
    """
    protocols = {agent.id: agent.harness.tool_call_protocol for agent in (game.white, game.black)}
    return GameReadModel(
        id=game.id,
        experiment_id=game.experiment_id,
        white=game.white,
        black=game.black,
        start_fen=game.start_fen,
        status=game.status,
        result=game.result,
        termination=None if game.termination is None else Termination(game.termination),
        forfeit_reason=None if game.forfeit_reason is None else ForfeitReason(game.forfeit_reason),
        pgn=game.pgn,
        started_at=game.started_at,
        finished_at=game.finished_at,
        turns=tuple(_turn_read_model(turn, protocols[turn.agent_id]) for turn in game.turns),
        turn_in_progress=None
        if game.turn_in_progress is None
        else _turn_in_progress_read_model(game.turn_in_progress),
        seed=game.seed,
    )


def _turn_in_progress_read_model(turn: TurnRecord) -> TurnInProgressReadModel:
    return TurnInProgressReadModel(
        ply=turn.ply,
        color=turn.color,
        agent_id=turn.agent_id,
        model_call_count=len(turn.model_calls),
        tool_calls=_turn_read_model_tool_calls(turn),
    )


def _turn_read_model_tool_calls(turn: TurnRecord) -> tuple[ToolCallReadModel, ...]:
    return tuple(
        ToolCallReadModel(
            sequence=c.sequence,
            model_call_sequence=c.model_call_sequence,
            call_id=c.call_id,
            name=c.name,
            arguments=c.arguments,
            result=c.result,
            validity=c.validity,
            nul_replaced=False,
            illegal_move_kind=c.illegal_move_kind,
            notation_mismatch=c.notation_mismatch,
        )
        for c in sorted(turn.tool_calls, key=lambda c: c.sequence)
    )


def _turn_read_model(turn: TurnRecord, protocol: ToolCallProtocol) -> TurnReadModel:
    assert turn.outcome is not None, "only a Turn in progress has no outcome"
    calls = sorted(turn.model_calls, key=lambda c: c.sequence)
    return TurnReadModel(
        ply=turn.ply,
        color=turn.color,
        agent_id=turn.agent_id,
        fen_before=turn.fen_before,
        turn_message=turn.turn_message,
        note_received=turn.note_received,
        note_written=turn.note_written,
        note_truncated=turn.note_truncated,
        outcome=turn.outcome,
        move_uci=turn.move_uci,
        move_san=turn.move_san,
        forfeit_reason=turn.forfeit_reason,
        model_call_count=len(turn.model_calls),
        illegal_move_attempts=turn.illegal_move_attempts,
        malformed_tool_calls=turn.malformed_tool_calls,
        input_tokens=turn.input_tokens,
        output_tokens=turn.output_tokens,
        reasoning_tokens=turn.reasoning_tokens,
        model_calls=tuple(_model_call_read_model(c, protocol) for c in calls),
        tool_calls=_turn_read_model_tool_calls(turn),
        infrastructure_events=tuple(
            _event_read_model(number, e)
            for number, e in enumerate(turn.infrastructure_events, start=1)
        ),
    )


def _model_call_read_model(call: ModelCallRecord, protocol: ToolCallProtocol) -> ModelCallReadModel:
    words = reply_texts(call.raw_response, protocol)
    return ModelCallReadModel(
        sequence=call.sequence,
        raw_request=call.raw_request,
        raw_response=call.raw_response,
        input_tokens=call.input_tokens,
        output_tokens=call.output_tokens,
        reasoning_tokens=call.reasoning_tokens,
        latency_ms=call.latency_ms,
        retries=call.retries,
        finish_reason=call.finish_reason,
        nul_replaced=False,
        cost_usd=call.cost_usd,
        price_table_version=call.price_table_version,
        reply_text=words.reply,
        reasoning_text=words.reasoning,
    )


def _event_read_model(sequence: int, event: InfrastructureEvent) -> InfrastructureEventReadModel:
    return InfrastructureEventReadModel(
        sequence=sequence,
        model_call_sequence=event.model_call_sequence,
        kind=event.kind,
        message=event.message,
        status_code=event.status_code,
        retry_after_seconds=event.retry_after_seconds,
        latency_ms=event.latency_ms,
        possibly_billed=event.possibly_billed,
        raw_request=event.raw_request,
        raw_response=event.raw_response,
        nul_replaced=False,
    )
