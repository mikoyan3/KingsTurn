"""Where the credit went (#33, product design §2): the Spending screen and an Experiment's Cost tab.

Read each time they are asked for, from the stored model calls; nothing is stored. The amounts are
the same sums the Spending caps check, so a breakdown adds up to the spend it breaks down.
"""

from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from decimal import Decimal
from uuid import UUID

from kingsturn.application.game_queue import NoSuchExperiment
from kingsturn.application.ports.experiments import ExperimentRepository, GameSummary
from kingsturn.application.ports.games import ConfigurationRepository, ExperimentReadModel
from kingsturn.application.ports.spending import (
    NOTHING_SPENT,
    CostTally,
    ModelSpend,
    SpendBreakdownRepository,
)
from kingsturn.domain.harness import Agent
from kingsturn.domain.spending import cost_per_move


@dataclass(frozen=True)
class SpendingOverview:
    """Global spend against the global Spending cap, by Experiment and by Model.

    ``price_table_version`` is the table new model calls are priced with;
    ``recorded_price_table_versions`` the ones the stored costs used.
    """

    spend_usd: Decimal
    cap_usd: Decimal
    price_table_version: str
    recorded_price_table_versions: tuple[str, ...]
    experiments: tuple[ExperimentReadModel, ...]
    models: tuple[ModelSpend, ...]


def spending_overview(
    configuration: ConfigurationRepository,
    spend: SpendBreakdownRepository,
    *,
    global_cap_usd: Decimal,
    price_table_version: str,
) -> SpendingOverview:
    """The Spending screen: every Experiment, most spent first, and every Model that has played."""
    experiments = sorted(
        configuration.list_experiments(), key=lambda experiment: -experiment.spend_usd
    )
    return SpendingOverview(
        spend_usd=spend.spend_usd(),
        cap_usd=global_cap_usd,
        price_table_version=price_table_version,
        recorded_price_table_versions=tuple(spend.price_table_versions()),
        experiments=tuple(experiments),
        models=tuple(spend.spend_by_model()),
    )


@dataclass(frozen=True)
class AgentCost:
    """One Agent's Turns in the Experiment's Games and what they cost.

    ``cost_per_move_usd`` is ``None`` with no Move, or when a model call had no price.
    """

    agent: Agent
    tally: CostTally

    @property
    def cost_per_move_usd(self) -> Decimal | None:
        return _per_move(self.tally)


@dataclass(frozen=True)
class GameCost:
    """One Game of the Experiment and what its stored Turns cost (a queued Game: nothing)."""

    game: GameSummary
    tally: CostTally

    @property
    def cost_per_move_usd(self) -> Decimal | None:
        return _per_move(self.tally)


@dataclass(frozen=True)
class ExperimentCost:
    """The Experiment's Cost tab: its spend against its cap, per Agent, per Game and per Move."""

    experiment: ExperimentReadModel
    total: CostTally
    agents: tuple[AgentCost, ...]
    games: tuple[GameCost, ...]

    @property
    def cost_per_move_usd(self) -> Decimal | None:
        return _per_move(self.total)


def experiment_cost(
    configuration: ConfigurationRepository,
    experiments: ExperimentRepository,
    spend: SpendBreakdownRepository,
    experiment_id: UUID,
) -> ExperimentCost:
    """The Experiment's cost by Agent (in its Agents' order) and by Game (in play order).

    The Agent rows, Game rows and total are folded from one snapshot of the stored cost, so they
    add up even while a Game is being played. Raises ``NoSuchExperiment`` if there is no such
    Experiment.
    """
    experiment = configuration.get_experiment(experiment_id)
    games = experiments.list_games(experiment_id)
    if experiment is None or games is None:
        raise NoSuchExperiment(experiment_id)
    tallies = spend.cost_by_game_and_agent(experiment_id)
    by_agent: dict[UUID, list[CostTally]] = defaultdict(list)
    by_game: dict[UUID, list[CostTally]] = defaultdict(list)
    for (game_id, agent_id), tally in tallies.items():
        by_agent[agent_id].append(tally)
        by_game[game_id].append(tally)
    return ExperimentCost(
        experiment=experiment,
        total=_sum(tallies.values()),
        agents=tuple(AgentCost(agent, _sum(by_agent[agent.id])) for agent in experiment.agents),
        games=tuple(GameCost(game, _sum(by_game[game.id])) for game in games),
    )


def _sum(tallies: Iterable[CostTally]) -> CostTally:
    total = NOTHING_SPENT
    for tally in tallies:
        total = CostTally(
            spend_usd=total.spend_usd + tally.spend_usd,
            model_calls=total.model_calls + tally.model_calls,
            unpriced_model_calls=total.unpriced_model_calls + tally.unpriced_model_calls,
            turns=total.turns + tally.turns,
            moves=total.moves + tally.moves,
        )
    return total


def _per_move(tally: CostTally) -> Decimal | None:
    return cost_per_move(tally.spend_usd, tally.moves, tally.unpriced_model_calls)
