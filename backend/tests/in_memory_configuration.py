"""An in-memory ``ConfigurationRepository`` of the v1 Experiment: test support, never shipped."""

from decimal import Decimal
from uuid import UUID

from game_seats import in_memory_seats
from kingsturn.application.ports.games import ExperimentReadModel
from kingsturn.domain.harness import Agent
from kingsturn.domain.spending import DEFAULT_EXPERIMENT_SPENDING_CAP_USD


class InMemoryConfiguration:
    """One Experiment, its two Agents (``in_memory_seats``) and, on request, Agents outside it."""

    def __init__(
        self,
        *,
        spending_cap_usd: Decimal = DEFAULT_EXPERIMENT_SPENDING_CAP_USD,
        outsiders: tuple[Agent, ...] = (),
    ) -> None:
        seats = in_memory_seats()
        self._experiment = ExperimentReadModel(
            seats.experiment_id,
            "v1",
            (seats.white, seats.black),
            spending_cap_usd=spending_cap_usd,
        )
        self._agents = {agent.id: agent for agent in (seats.white, seats.black, *outsiders)}

    def get_agent(self, agent_id: UUID) -> Agent | None:
        return self._agents.get(agent_id)

    def get_experiment(self, experiment_id: UUID) -> ExperimentReadModel | None:
        return self._experiment if experiment_id == self._experiment.id else None

    def list_experiments(
        self, *, after: UUID | None = None, limit: int | None = None
    ) -> list[ExperimentReadModel]:
        return [self._experiment] if after is None and limit != 0 else []

    def experiment_agent_ids(self, experiment_id: UUID) -> frozenset[UUID] | None:
        experiment = self.get_experiment(experiment_id)
        return None if experiment is None else frozenset(a.id for a in experiment.agents)
