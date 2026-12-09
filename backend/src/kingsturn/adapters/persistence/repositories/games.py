"""The Game repository port's SQL adapter: Games and their Turn traces.

The rows a Turn is written as are built in ``turn_rows.py``; the read model is built from the rows
in ``game_reads.py``. The Game queue, the spend and the Evaluation sets have their own adapters.
"""

from collections.abc import Sequence
from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories.game_reads import game_read_model, running_game
from kingsturn.adapters.persistence.repositories.rows import agent_from_row
from kingsturn.adapters.persistence.repositories.turn_rows import (
    add_event_to_last_turn,
    add_turn_rows,
    delete_turn_in_progress,
    turn_in_progress_row,
)
from kingsturn.adapters.persistence.tables import GameRow, IdempotencyKeyRow, TurnRow
from kingsturn.application.game_read_model import GameReadModel
from kingsturn.application.ports.games import (
    ClaimedGame,
    GameNoLongerRunning,
    IdempotencyKey,
    IdempotencyKeyReused,
    RunningGame,
)
from kingsturn.domain.games import DecidedEnding, GameEnding, GameSeats, GameStatus
from kingsturn.domain.turns import TurnRecord


class SqlGameRepository:
    """Games and their Turn traces in the database. Each method is one transaction."""

    def __init__(self, database: Database) -> None:
        self._sessions = database.sessions

    def queue_games(
        self,
        games: Sequence[GameSeats],
        *,
        queued_at: datetime,
        idempotency: IdempotencyKey | None = None,
    ) -> list[UUID]:
        rows = [
            GameRow(
                id=uuid4(),
                experiment_id=seats.experiment_id,
                white_agent_id=seats.white.id,
                black_agent_id=seats.black.id,
                start_fen=seats.start_fen,
                status=str(GameStatus.QUEUED),
                started_at=queued_at,
                seed=seats.seed,
            )
            for seats in games
        ]
        ids = [row.id for row in rows]
        with self._sessions() as session, session.begin():
            if idempotency is not None:
                earlier = _claim_key(session, idempotency, ids, queued_at)
                if earlier is not None:
                    return earlier
            # One flush per row: the database numbers ``queue_number`` in insertion order, which
            # a batched insert does not promise.
            for row in rows:
                session.add(row)
                session.flush()
        return ids

    def claim_next_queued(self, *, claimed_at: datetime) -> ClaimedGame | None:
        # FOR UPDATE SKIP LOCKED: a concurrent claimer skips the row this transaction has locked
        # and takes the next one, so no Game is claimed twice and no claimer waits for another.
        # ``of=GameRow`` because the Agents are joined in and only the Game row is to be locked.
        statement = (
            select(GameRow)
            .where(GameRow.status == str(GameStatus.QUEUED))
            .order_by(GameRow.started_at, GameRow.queue_number)
            .limit(1)
            .with_for_update(skip_locked=True, of=GameRow)
        )
        with self._sessions() as session, session.begin():
            game = session.scalars(statement).one_or_none()
            if game is None:
                return None
            game.status = str(GameStatus.RUNNING)
            game.started_at = claimed_at
            return ClaimedGame(
                game_id=game.id,
                experiment_id=game.experiment_id,
                white=agent_from_row(game.white_agent),
                black=agent_from_row(game.black_agent),
                start_fen=game.start_fen,
                seed=game.seed,
            )

    def add_turn(self, game_id: UUID, turn: TurnRecord) -> None:
        with self._sessions() as session, session.begin():
            _lock_running_game(session, game_id)
            add_turn_rows(session, game_id, turn)
            delete_turn_in_progress(session, game_id)

    def save_turn_in_progress(self, game_id: UUID, turn: TurnRecord) -> None:
        with self._sessions() as session, session.begin():
            try:
                _lock_running_game(session, game_id)
            except GameNoLongerRunning:
                return  # closed meanwhile (by the sweep): a closed Game has no Turn in progress
            session.merge(turn_in_progress_row(game_id, turn))

    def close_game(
        self,
        game_id: UUID,
        ending: GameEnding,
        *,
        pgn: str,
        finished_at: datetime,
    ) -> None:
        with self._sessions() as session, session.begin():
            game = _lock_running_game(session, game_id)
            if isinstance(ending, DecidedEnding):
                game.status = str(GameStatus.FINISHED)
                game.result = str(ending.outcome.result)
                game.termination = str(ending.outcome.termination)
                game.forfeit_reason = (
                    None if ending.forfeit_reason is None else str(ending.forfeit_reason)
                )
            else:
                if ending.turn is not None:
                    add_turn_rows(session, game_id, ending.turn)
                elif ending.event is not None:
                    add_event_to_last_turn(session, game, ending.event)
                game.status = str(GameStatus.ABORTED)
            game.pgn = pgn
            game.finished_at = finished_at
            delete_turn_in_progress(session, game_id)

    def running_games(self) -> list[RunningGame]:
        with self._sessions() as session:
            statement = (
                select(GameRow)
                .where(GameRow.status == str(GameStatus.RUNNING))
                .order_by(GameRow.started_at, GameRow.id)
                .options(selectinload(GameRow.turns), selectinload(GameRow.turn_in_progress))
            )
            return [running_game(game) for game in session.scalars(statement)]

    def game_status(self, game_id: UUID) -> GameStatus | None:
        """One column of one row: whether the Game exists, without its Turns (audit API-4)."""
        with self._sessions() as session:
            status = session.scalar(select(GameRow.status).where(GameRow.id == game_id))
            return None if status is None else GameStatus(status)

    def read_game(self, game_id: UUID) -> GameReadModel | None:
        """A Game with every Turn and its full trace, read as the Game read model (#105)."""
        with self._sessions() as session:
            statement = (
                select(GameRow)
                .where(GameRow.id == game_id)
                .options(
                    selectinload(GameRow.turns).selectinload(TurnRow.model_calls),
                    selectinload(GameRow.turns).selectinload(TurnRow.tool_calls),
                    selectinload(GameRow.turns).selectinload(TurnRow.infrastructure_events),
                    selectinload(GameRow.turn_in_progress),
                )
            )
            game = session.scalars(statement).one_or_none()
            return None if game is None else game_read_model(game)


def _lock_running_game(session: Session, game_id: UUID) -> GameRow:
    """The Game row, locked until the transaction ends, if the Game is still ``running``.

    A write to a Game closed meanwhile by the stale-Game sweep (#68) must not happen, or an aborted
    Game could gain Turns or a result. The lock also makes the check and the write one step.
    """
    game = session.scalars(
        select(GameRow).where(GameRow.id == game_id).with_for_update(of=GameRow)
    ).one()
    if game.status != str(GameStatus.RUNNING):
        raise GameNoLongerRunning(game_id)
    return game


def _claim_key(
    session: Session, idempotency: IdempotencyKey, game_ids: list[UUID], queued_at: datetime
) -> list[UUID] | None:
    """Store the key with the Games about to be queued, or return the Games it queued before.

    ``None``: the key is new and now stored with ``game_ids``. A list: the key was stored, with the
    same fingerprint, so nothing is to be queued. A concurrent request with the same key holds the
    key's row until its transaction ends; ``ON CONFLICT`` waits for it and then sees its row.
    """
    inserted = session.execute(
        insert(IdempotencyKeyRow)
        .values(
            key=idempotency.key,
            request_fingerprint=idempotency.fingerprint,
            game_ids=game_ids,
            created_at=queued_at,
        )
        .on_conflict_do_nothing(index_elements=[IdempotencyKeyRow.key])
        .returning(IdempotencyKeyRow.key)
    ).first()
    if inserted is not None:
        return None
    stored = session.scalars(
        select(IdempotencyKeyRow).where(IdempotencyKeyRow.key == idempotency.key)
    ).one()
    if stored.request_fingerprint != idempotency.fingerprint:
        raise IdempotencyKeyReused(idempotency.key)
    return list(stored.game_ids)
