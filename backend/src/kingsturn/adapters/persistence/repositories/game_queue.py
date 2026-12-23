"""The Game queue port's SQL adapter (#26): its status, its controls and its next Game."""

from datetime import datetime

from sqlalchemy import Select, func, select
from sqlalchemy.dialects.postgresql import insert

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories.rows import agent_from_row
from kingsturn.adapters.persistence.repositories.spend import total_spend_usd
from kingsturn.adapters.persistence.tables import GameRow, QueueControlRow
from kingsturn.application.ports.games import QueueStatus, RunningGameSummary
from kingsturn.domain.games import GameSeats, GameStatus

QUEUE_CONTROL_ID = 1
"""The one row of ``queue_control``."""


def next_queued_game() -> Select[GameRow]:
    """The queued Game the next claim takes: what is claimed, and what the Spending caps check."""
    return (
        select(GameRow)
        .where(GameRow.status == str(GameStatus.QUEUED))
        .order_by(GameRow.started_at, GameRow.queue_number)
        .limit(1)
    )


class SqlGameQueue:
    """The Game queue as stored: the queued Games in order, and the one control row (ADR-0026)."""

    def __init__(self, database: Database) -> None:
        self._sessions = database.sessions

    def queue_status(self) -> QueueStatus:
        with self._sessions() as session:
            running = session.scalars(
                select(GameRow)
                .where(GameRow.status == str(GameStatus.RUNNING))
                .order_by(GameRow.started_at, GameRow.queue_number)
                .limit(1)
            ).one_or_none()
            queued = session.scalar(
                select(func.count()).where(GameRow.status == str(GameStatus.QUEUED))
            )
            control = session.get(QueueControlRow, QUEUE_CONTROL_ID)
            return QueueStatus(
                running=None
                if running is None
                else RunningGameSummary(
                    running.id, running.white_agent.name, running.black_agent.name
                ),
                queued=queued or 0,
                spend_usd=total_spend_usd(session),
                stop_requested=control is not None and control.stop_requested,
            )

    def next_queued(self) -> GameSeats | None:
        with self._sessions() as session:
            game = session.scalars(next_queued_game()).one_or_none()
            if game is None:
                return None
            return GameSeats(
                experiment_id=game.experiment_id,
                white=agent_from_row(game.white_agent),
                black=agent_from_row(game.black_agent),
                start_fen=game.start_fen,
                seed=game.seed,
            )

    def stop_requested(self) -> bool:
        with self._sessions() as session:
            control = session.get(QueueControlRow, QUEUE_CONTROL_ID)
            return control is not None and control.stop_requested

    def stop_after_current(self) -> None:
        self._set_control(stop_requested=True)

    def resume(self) -> None:
        self._set_control(stop_requested=False, runner_paused_until=None)

    def pause_runner(self, until: datetime) -> None:
        self._set_control(runner_paused_until=until)

    def _set_control(self, **controls: bool | datetime | None) -> None:
        """Write the given controls and leave the others as they are."""
        statement = (
            insert(QueueControlRow)
            .values({"id": QUEUE_CONTROL_ID, "stop_requested": False, **controls})
            .on_conflict_do_update(index_elements=["id"], set_=controls)
        )
        with self._sessions() as session, session.begin():
            session.execute(statement)
