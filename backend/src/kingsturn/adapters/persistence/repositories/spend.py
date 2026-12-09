"""The spend port's SQL adapter (#27): what the stored model calls cost, for the Spending caps."""

from collections.abc import Collection
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import InstrumentedAttribute, Session

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.tables import AgentRow, GameRow, ModelCallRow, TurnRow
from kingsturn.application.ports.spending import CostTally, ModelSpend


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

    def spend_by_model(self) -> list[ModelSpend]:
        statement = (
            select(
                AgentRow.model,
                func.coalesce(func.sum(ModelCallRow.cost_usd), 0),
                func.count(),
                func.count() - func.count(ModelCallRow.cost_usd),
            )
            .select_from(ModelCallRow)
            .join(TurnRow, ModelCallRow.turn_id == TurnRow.id)
            .join(AgentRow, TurnRow.agent_id == AgentRow.id)
            .group_by(AgentRow.model)
        )
        with self._sessions() as session:
            rows = [
                ModelSpend(
                    model=model,
                    spend_usd=Decimal(cost or 0),
                    model_calls=calls,
                    unpriced_model_calls=n,
                )
                for model, cost, calls, n in session.execute(statement)
            ]
        return sorted(rows, key=lambda row: (-row.spend_usd, row.model))

    def price_table_versions(self) -> list[str]:
        statement = (
            select(ModelCallRow.price_table_version)
            .where(ModelCallRow.price_table_version.is_not(None))
            .distinct()
            .order_by(ModelCallRow.price_table_version)
        )
        with self._sessions() as session:
            return [version for version in session.scalars(statement) if version is not None]

    def cost_by_agent(self, experiment_id: UUID) -> dict[UUID, CostTally]:
        return self._tallies(TurnRow.agent_id, experiment_id)

    def cost_by_game(self, experiment_id: UUID) -> dict[UUID, CostTally]:
        return self._tallies(TurnRow.game_id, experiment_id)

    def _tallies(
        self, key: InstrumentedAttribute[UUID], experiment_id: UUID
    ) -> dict[UUID, CostTally]:
        # Summed per Turn first, so a Turn with several model calls is still one Turn.
        calls = (
            select(
                ModelCallRow.turn_id,
                func.sum(ModelCallRow.cost_usd).label("cost"),
                func.count().label("calls"),
                (func.count() - func.count(ModelCallRow.cost_usd)).label("unpriced"),
            )
            .group_by(ModelCallRow.turn_id)
            .subquery()
        )
        statement = (
            select(
                key,
                func.coalesce(func.sum(calls.c.cost), 0),
                func.coalesce(func.sum(calls.c.calls), 0),
                func.coalesce(func.sum(calls.c.unpriced), 0),
                func.count(TurnRow.id),
                func.count().filter(TurnRow.outcome == "move"),
            )
            .join(GameRow, TurnRow.game_id == GameRow.id)
            .outerjoin(calls, calls.c.turn_id == TurnRow.id)
            .where(GameRow.experiment_id == experiment_id)
            .group_by(key)
        )
        with self._sessions() as session:
            return {
                row_key: CostTally(
                    # A zero at the column's scale is "0E-10": served as "0" instead.
                    spend_usd=Decimal(cost or 0),
                    model_calls=int(n_calls),
                    unpriced_model_calls=int(unpriced),
                    turns=turns,
                    moves=moves,
                )
                for row_key, cost, n_calls, unpriced, turns, moves in session.execute(statement)
            }
