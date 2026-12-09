"""The spend port's SQL adapter (#27): what the stored model calls cost, for the Spending caps."""

from collections.abc import Collection
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.tables import GameRow, ModelCallRow, TurnRow


def total_spend_usd(session: Session, experiment_id: UUID | None = None) -> Decimal:
    """USD of every priced model call stored, in the Experiment's Games or in all of them.

    Shared with the Game queue's status, which shows the spend so far.
    """
    statement = select(func.coalesce(func.sum(ModelCallRow.cost_usd), 0))
    if experiment_id is not None:
        statement = (
            statement.join(TurnRow, ModelCallRow.turn_id == TurnRow.id)
            .join(GameRow, TurnRow.game_id == GameRow.id)
            .where(GameRow.experiment_id == experiment_id)
        )
    # The column's scale: a plain decimal, never "1E+1".
    return Decimal(session.scalar(statement) or 0)


def spend_by_experiment(session: Session, experiment_ids: Collection[UUID]) -> dict[UUID, Decimal]:
    """USD of every priced model call stored in each Experiment's Games; absent when none (#30)."""
    statement = (
        select(GameRow.experiment_id, func.sum(ModelCallRow.cost_usd))
        .join(TurnRow, ModelCallRow.turn_id == TurnRow.id)
        .join(GameRow, TurnRow.game_id == GameRow.id)
        .where(GameRow.experiment_id.in_(list(experiment_ids)))
        .group_by(GameRow.experiment_id)
    )
    return {experiment_id: Decimal(cost or 0) for experiment_id, cost in session.execute(statement)}


class SqlSpendRepository:
    """The spend so far and the Agents' measured cost per Turn, from the stored model calls."""

    def __init__(self, database: Database) -> None:
        self._sessions = database.sessions

    def spend_usd(self, experiment_id: UUID | None = None) -> Decimal:
        with self._sessions() as session:
            return total_spend_usd(session, experiment_id)

    def measured_cost_per_turn(self, agent_ids: Collection[UUID]) -> dict[UUID, Decimal]:
        # One row per Turn whose model calls are all priced (COUNT(cost) skips NULLs).
        priced_turns = (
            select(
                ModelCallRow.turn_id,
                func.sum(ModelCallRow.cost_usd).label("cost"),
            )
            .group_by(ModelCallRow.turn_id)
            .having(func.count() == func.count(ModelCallRow.cost_usd))
            .subquery()
        )
        statement = (
            select(TurnRow.agent_id, func.avg(priced_turns.c.cost))
            .join(priced_turns, priced_turns.c.turn_id == TurnRow.id)
            .where(TurnRow.agent_id.in_(list(agent_ids)))
            .group_by(TurnRow.agent_id)
        )
        with self._sessions() as session:
            return {agent_id: Decimal(cost) for agent_id, cost in session.execute(statement)}
