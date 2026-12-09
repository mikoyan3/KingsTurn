"""The configuration port's SQL adapter: Experiments, Agents and Harness versions."""

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import selectinload

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories.pages import after_row
from kingsturn.adapters.persistence.repositories.rows import agent_from_row, harness_entry_from_row
from kingsturn.adapters.persistence.tables import AgentRow, ExperimentRow, HarnessVersionRow
from kingsturn.application.ports.games import ExperimentReadModel
from kingsturn.application.ports.harness_versions import (
    HarnessVersionEntry,
    HarnessVersionNameTaken,
)
from kingsturn.domain.harness import Agent


class SqlConfigurationRepository:
    """Experiments, Agents and Harness versions from the database."""

    def __init__(self, database: Database) -> None:
        self._sessions = database.sessions

    def list_harness_versions(
        self, *, after: UUID | None = None, limit: int | None = None
    ) -> list[HarnessVersionEntry]:
        order = (HarnessVersionRow.created_at, HarnessVersionRow.name)  # names are unique
        with self._sessions() as session:
            statement = select(HarnessVersionRow).order_by(*order).limit(limit)
            if after is not None:
                statement = statement.where(after_row(session, HarnessVersionRow.id, after, order))
            return [harness_entry_from_row(row) for row in session.scalars(statement)]

    def get_harness_version(self, version_id: UUID) -> HarnessVersionEntry | None:
        with self._sessions() as session:
            row = session.get(HarnessVersionRow, version_id)
            return None if row is None else harness_entry_from_row(row)

    def add_harness_version(self, entry: HarnessVersionEntry) -> None:
        version = entry.version
        budget = version.turn_budget
        values = {
            "id": version.id,
            "name": version.name,
            "system_prompt": version.system_prompt,
            "turn_message_template": version.turn_message_template,
            "no_tool_call_reminder": version.no_tool_call_reminder,
            "tool_set": version.tool_set,
            "tool_call_protocol": str(version.tool_call_protocol),
            "temperature": version.temperature,
            "reasoning_effort": version.reasoning_effort,
            "max_model_calls": budget.max_model_calls,
            "max_output_tokens": budget.max_output_tokens,
            "max_illegal_move_attempts": budget.max_illegal_move_attempts,
            "max_malformed_tool_calls": budget.max_malformed_tool_calls,
            "max_note_chars": budget.max_note_chars,
            "created_at": entry.created_at,
            "based_on_id": entry.based_on_id,
            "change_note": entry.change_note,
        }
        with self._sessions() as session, session.begin():
            inserted = session.execute(
                insert(HarnessVersionRow)
                .values(**values)
                .on_conflict_do_nothing(index_elements=[HarnessVersionRow.name])
                .returning(HarnessVersionRow.id)
            ).first()
        if inserted is None:
            raise HarnessVersionNameTaken(version.name)

    def get_agent(self, agent_id: UUID) -> Agent | None:
        with self._sessions() as session:
            row = session.get(AgentRow, agent_id)
            if row is None:
                return None
            return agent_from_row(row)

    def experiment_agent_ids(self, experiment_id: UUID) -> frozenset[UUID] | None:
        with self._sessions() as session:
            row = session.get(ExperimentRow, experiment_id)
            return None if row is None else frozenset(agent.id for agent in row.agents)

    def get_experiment(self, experiment_id: UUID) -> ExperimentReadModel | None:
        with self._sessions() as session:
            row = session.get(ExperimentRow, experiment_id)
            return None if row is None else _experiment_read_model(row)

    def list_experiments(
        self, *, after: UUID | None = None, limit: int | None = None
    ) -> list[ExperimentReadModel]:
        """The Experiments with their Agents and Harness versions, oldest first, a page of them."""
        order = (ExperimentRow.created_at, ExperimentRow.id)
        with self._sessions() as session:
            statement = (
                select(ExperimentRow)
                .options(selectinload(ExperimentRow.agents))
                .order_by(*order)
                .limit(limit)
            )
            if after is not None:
                statement = statement.where(after_row(session, ExperimentRow.id, after, order))
            return [_experiment_read_model(row) for row in session.scalars(statement)]


def _experiment_read_model(row: ExperimentRow) -> ExperimentReadModel:
    return ExperimentReadModel(
        id=row.id,
        name=row.name,
        agents=tuple(agent_from_row(agent) for agent in row.agents),
        opening_suite=row.opening_suite,
        spending_cap_usd=row.spending_cap_usd,
    )
