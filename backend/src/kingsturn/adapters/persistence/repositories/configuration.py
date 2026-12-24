"""The configuration port's SQL adapter: Experiments, Agents and Harness versions.

One module for the three ports: an Experiment is made of Agents and Harness versions in one
transaction, with the same row mapping.
"""

from collections import defaultdict
from collections.abc import Sequence
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories.game_details import (
    judgements,
    pairs_by_game,
    positions,
)
from kingsturn.adapters.persistence.repositories.pages import after_row
from kingsturn.adapters.persistence.repositories.rows import agent_from_row, harness_entry_from_row
from kingsturn.adapters.persistence.repositories.spend import spend_by_experiment
from kingsturn.adapters.persistence.tables import (
    AgentRow,
    ExperimentRow,
    GameRow,
    HarnessVersionRow,
)
from kingsturn.application.experiments import InvalidExperiment
from kingsturn.application.harness_versions import UnknownHarnessVersion
from kingsturn.application.ports.experiments import (
    AgentChoice,
    ExperimentNameTaken,
    GameDetails,
    GameSummary,
    NewExperiment,
)
from kingsturn.application.ports.games import ExperimentReadModel
from kingsturn.application.ports.harness_versions import (
    HarnessVersionEntry,
    HarnessVersionNameTaken,
)
from kingsturn.domain.experiments import GameCounts
from kingsturn.domain.games import GameStatus
from kingsturn.domain.harness import MAX_AGENT_NAME_CHARS, Agent, agent_name

_EXPERIMENT_NAME_CONSTRAINT = "experiments_name_key"
"""PostgreSQL's name for the unique constraint on ``experiments.name`` (migration 0002)."""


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
            "tools": list(version.tools),
            "tool_call_protocol": str(version.tool_call_protocol),
            "temperature": version.temperature,
            "reasoning_effort": version.reasoning_effort,
            "max_model_calls": budget.max_model_calls,
            "max_output_tokens": budget.max_output_tokens,
            "max_illegal_move_attempts": budget.max_illegal_move_attempts,
            "max_malformed_tool_calls": budget.max_malformed_tool_calls,
            "max_note_chars": budget.max_note_chars,
            "explanation_sentence_version": version.explanation_sentence_version,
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
            return None if row is None else _experiment_read_model(session, row)

    def add_experiment(self, experiment: NewExperiment) -> ExperimentReadModel:
        with self._sessions() as session, session.begin():
            if session.scalar(
                select(ExperimentRow.id).where(ExperimentRow.name == experiment.name)
            ):
                raise ExperimentNameTaken(experiment.name)
            row = ExperimentRow(
                id=experiment.id,
                name=experiment.name,
                created_at=experiment.created_at,
                opening_suite=experiment.opening_suite,
                spending_cap_usd=experiment.spending_cap_usd,
                agents=[_agent_for(session, choice) for choice in experiment.agents],
            )
            session.add(row)
            try:
                session.flush()
            except IntegrityError as error:
                if _violated_constraint(error) == _EXPERIMENT_NAME_CONSTRAINT:
                    # A concurrent request took the name after the check above.
                    raise ExperimentNameTaken(experiment.name) from error
                raise
            # Read back as stored, so the cap has the column's scale ("5.00") as every read has.
            session.refresh(row)
            return _experiment_read_model(session, row)

    def agents_for(self, choices: Sequence[AgentChoice]) -> tuple[Agent, ...]:
        with self._sessions() as session:
            return tuple(_agent_value(session, choice) for choice in choices)

    def list_games(self, experiment_id: UUID) -> list[GameSummary] | None:
        with self._sessions() as session:
            if session.get(ExperimentRow, experiment_id) is None:
                return None
            return [
                _game_summary(game)
                for game in session.scalars(
                    select(GameRow)
                    .where(GameRow.experiment_id == experiment_id)
                    .order_by(GameRow.queue_number)
                )
            ]

    def list_game_details(
        self, experiment_id: UUID, *, after: UUID | None = None, limit: int | None = None
    ) -> list[GameDetails] | None:
        order = (GameRow.queue_number,)  # unique: the order the worker claims Games in
        of_experiment = GameRow.experiment_id == experiment_id
        with self._sessions() as session:
            if session.get(ExperimentRow, experiment_id) is None:
                return None
            statement = select(GameRow).where(of_experiment).order_by(*order).limit(limit)
            if after is not None:
                statement = statement.where(
                    after_row(session, GameRow.id, after, order, within=of_experiment)
                )
            games = session.scalars(statement).all()
            ids = [game.id for game in games]
            pairs = pairs_by_game(session, experiment_id)
            fens = positions(session, ids)
            judged = judgements(session, ids)
            return [
                GameDetails(
                    summary=_game_summary(game),
                    fen=fens.get(game.id, game.start_fen),
                    forfeit_reason=game.forfeit_reason,
                    pair=pairs.get(game.id),
                    judgement=judged.get(game.id),
                )
                for game in games
            ]

    def latest_finished_game(self) -> GameSummary | None:
        with self._sessions() as session:
            game = session.scalars(
                select(GameRow)
                .where(GameRow.status == str(GameStatus.FINISHED))
                # Games are claimed in queue order, so it settles two finished at the same instant.
                .order_by(GameRow.finished_at.desc(), GameRow.queue_number.desc())
                .limit(1)
            ).first()
            return None if game is None else _game_summary(game)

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
            return _experiment_read_models(session, list(session.scalars(statement)))


def _game_summary(game: GameRow) -> GameSummary:
    return GameSummary(
        id=game.id,
        white_agent_id=game.white_agent.id,
        white_agent_name=game.white_agent.name,
        white_agent_model=game.white_agent.model,
        black_agent_id=game.black_agent.id,
        black_agent_name=game.black_agent.name,
        black_agent_model=game.black_agent.model,
        status=GameStatus(game.status),
        result=game.result,
        termination=game.termination,
    )


def _violated_constraint(error: IntegrityError) -> str | None:
    diag = getattr(error.orig, "diag", None)
    name = getattr(diag, "constraint_name", None)
    return name if isinstance(name, str) else None


def _new_agent_name(choice: AgentChoice, version: HarnessVersionRow) -> str:
    name = agent_name(choice.model, version.name)
    if name is None:
        raise InvalidExperiment(
            f"The Agent of {choice.model} and {version.name!r} would have a name longer than "
            f"{MAX_AGENT_NAME_CHARS} characters; use a Harness version with a shorter name."
        )
    return name


def _version_and_agent(
    session: Session, choice: AgentChoice
) -> tuple[HarnessVersionRow, AgentRow | None]:
    """The pair's Harness version and the Agent that already plays it, if one does (#30)."""
    version = session.get(HarnessVersionRow, choice.harness_version_id)
    if version is None:
        raise UnknownHarnessVersion(f"No Harness version {choice.harness_version_id}")
    existing = session.scalars(
        select(AgentRow)
        .where(AgentRow.model == choice.model)
        .where(AgentRow.harness_version_id == choice.harness_version_id)
        .order_by(AgentRow.id)
        .limit(1)
    ).first()
    return version, existing


def _agent_value(session: Session, choice: AgentChoice) -> Agent:
    """The pair's Agent, or an unsaved one with a fresh id if it has none (for an estimate)."""
    version, existing = _version_and_agent(session, choice)
    if existing is not None:
        return agent_from_row(existing)
    return Agent(
        id=uuid4(),
        name=_new_agent_name(choice, version),
        model=choice.model,
        harness=harness_entry_from_row(version).version,
    )


def _agent_for(session: Session, choice: AgentChoice) -> AgentRow:
    """The Agent that plays this pair, created (and named) if there is none yet (#30)."""
    version, existing = _version_and_agent(session, choice)
    if existing is not None:
        return existing
    agent = AgentRow(
        id=uuid4(),
        name=_new_agent_name(choice, version),
        model=choice.model,
        harness_version=version,
    )
    session.add(agent)
    return agent


def _experiment_read_models(
    session: Session, rows: Sequence[ExperimentRow]
) -> list[ExperimentReadModel]:
    """The Experiments with their Games counted by status and their spend so far (#30)."""
    ids = [row.id for row in rows]
    counts: dict[UUID, dict[str, int]] = defaultdict(dict)
    for experiment_id, game_status, count in session.execute(
        select(GameRow.experiment_id, GameRow.status, func.count())
        .where(GameRow.experiment_id.in_(ids))
        .group_by(GameRow.experiment_id, GameRow.status)
    ):
        counts[experiment_id][game_status] = count
    spend = spend_by_experiment(session, ids)
    return [
        ExperimentReadModel(
            id=row.id,
            name=row.name,
            agents=tuple(agent_from_row(agent) for agent in row.agents),
            opening_suite=row.opening_suite,
            spending_cap_usd=row.spending_cap_usd,
            games=GameCounts(
                **{str(status): counts[row.id].get(status, 0) for status in GameStatus}
            ),
            spend_usd=spend.get(row.id, Decimal(0)),
        )
        for row in rows
    ]


def _experiment_read_model(session: Session, row: ExperimentRow) -> ExperimentReadModel:
    [experiment] = _experiment_read_models(session, [row])
    return experiment
