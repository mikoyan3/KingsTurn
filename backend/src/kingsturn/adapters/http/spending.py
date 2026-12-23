"""Where the credit went (#33, product design §2): the Spending screen and the Cost tile.

Every amount is a decimal string of USD summed from the stored model calls, the same sums the
Spending caps check, so a breakdown adds up to the spend it breaks down. Unpriced model calls add
nothing and are counted apart. Nothing is stored: each read sums again.
"""

from collections.abc import Iterable
from decimal import Decimal
from typing import TypedDict
from uuid import UUID

from fastapi import APIRouter
from pydantic import BaseModel, Field

from kingsturn.adapters.http import problems
from kingsturn.adapters.http.dependencies import (
    ConfigurationDep,
    ExperimentsDep,
    LineupDep,
    PriceTableDep,
    SettingsDep,
    SpendBreakdownDep,
)
from kingsturn.adapters.http.experiments import AgentRefResponse
from kingsturn.adapters.http.model_names import ModelDisplayName, ModelShortName, model_names
from kingsturn.adapters.http.problems import problem_responses
from kingsturn.application.ports.games import ExperimentReadModel
from kingsturn.application.ports.spending import CostTally, ModelSpend
from kingsturn.application.spending_report import (
    AgentCost,
    GameCost,
    experiment_cost,
    spending_overview,
)
from kingsturn.domain.games import GameStatus
from kingsturn.domain.lineup import LineupModel

router = APIRouter(tags=["spending"])

_UNPRICED = (
    "Model calls whose Model had no price in the Price table: they add nothing to the spend."
)
_PER_MOVE = (
    "USD per Move: the spend over the Moves played. ``null`` with no Move, or when a model call "
    "had no price (the spend is then incomplete)."
)


class ExperimentSpendResponse(BaseModel):
    """One Experiment's spend against its Spending cap."""

    id: UUID
    name: str
    spend_usd: Decimal
    spending_cap_usd: Decimal

    @classmethod
    def of(cls, experiment: ExperimentReadModel) -> "ExperimentSpendResponse":
        return cls(
            id=experiment.id,
            name=experiment.name,
            spend_usd=experiment.spend_usd,
            spending_cap_usd=experiment.spending_cap_usd,
        )


class ModelSpendResponse(BaseModel):
    """What one Model's stored model calls cost, across every Experiment."""

    model: str = Field(description="The Model's deployment name.")
    model_display_name: ModelDisplayName
    model_short_name: ModelShortName
    spend_usd: Decimal
    model_calls: int
    unpriced_model_calls: int = Field(description=_UNPRICED)

    @classmethod
    def of(cls, row: ModelSpend, lineup: Iterable[LineupModel]) -> "ModelSpendResponse":
        return cls(
            model=row.model,
            **model_names(row.model, lineup),
            spend_usd=row.spend_usd,
            model_calls=row.model_calls,
            unpriced_model_calls=row.unpriced_model_calls,
        )


class SpendingResponse(BaseModel):
    """Global spend against the global Spending cap, by Experiment and by Model."""

    spend_usd: Decimal = Field(description="USD of every priced model call stored so far.")
    cap_usd: Decimal = Field(description="The global Spending cap.")
    price_table_version: str = Field(description="The Price table new model calls are priced with.")
    recorded_price_table_versions: list[str] = Field(
        description="The Price table versions the stored costs were computed with."
    )
    experiments: list[ExperimentSpendResponse] = Field(
        description="Every Experiment, most spent first."
    )
    models: list[ModelSpendResponse] = Field(
        description="Every Model that has played, most spent first."
    )


@router.get("/spending", responses=problem_responses(problems.NO_DATABASE))
def get_spending(
    configuration: ConfigurationDep,
    spend: SpendBreakdownDep,
    settings: SettingsDep,
    price_table: PriceTableDep,
    lineup: LineupDep,
) -> SpendingResponse:
    """The Spending screen: global spend against the global cap, by Experiment and by Model."""
    overview = spending_overview(
        configuration,
        spend,
        global_cap_usd=settings.global_spending_cap_usd,
        price_table_version=price_table.version,
    )
    return SpendingResponse(
        spend_usd=overview.spend_usd,
        cap_usd=overview.cap_usd,
        price_table_version=overview.price_table_version,
        recorded_price_table_versions=list(overview.recorded_price_table_versions),
        experiments=[ExperimentSpendResponse.of(experiment) for experiment in overview.experiments],
        models=[ModelSpendResponse.of(row, lineup) for row in overview.models],
    )


class CostTallyFields(BaseModel):
    """What a set of stored Turns cost and what they played."""

    spend_usd: Decimal
    model_calls: int
    unpriced_model_calls: int = Field(description=_UNPRICED)
    turns: int
    moves: int = Field(description="Turns that ended in a Move.")
    cost_per_move_usd: Decimal | None = Field(description=_PER_MOVE)


class _TallyFields(TypedDict):
    """``CostTallyFields``' values, unpacked into a response's constructor (checked by mypy)."""

    spend_usd: Decimal
    model_calls: int
    unpriced_model_calls: int
    turns: int
    moves: int
    cost_per_move_usd: Decimal | None


def _tally_fields(tally: CostTally, cost_per_move_usd: Decimal | None) -> _TallyFields:
    return _TallyFields(
        spend_usd=tally.spend_usd,
        model_calls=tally.model_calls,
        unpriced_model_calls=tally.unpriced_model_calls,
        turns=tally.turns,
        moves=tally.moves,
        cost_per_move_usd=cost_per_move_usd,
    )


class AgentCostResponse(CostTallyFields):
    """One Agent's Turns in the Experiment's Games and what they cost."""

    agent: AgentRefResponse
    model: str
    model_display_name: ModelDisplayName
    model_short_name: ModelShortName

    @classmethod
    def of(cls, row: AgentCost, lineup: Iterable[LineupModel]) -> "AgentCostResponse":
        return cls(
            agent=AgentRefResponse(id=row.agent.id, name=row.agent.name),
            model=row.agent.model,
            **model_names(row.agent.model, lineup),
            **_tally_fields(row.tally, row.cost_per_move_usd),
        )


class GameCostResponse(CostTallyFields):
    """One Game of the Experiment and what its stored Turns cost (a queued Game: nothing yet)."""

    id: UUID
    white_agent: AgentRefResponse
    black_agent: AgentRefResponse
    status: GameStatus

    @classmethod
    def of(cls, row: GameCost) -> "GameCostResponse":
        game = row.game
        return cls(
            id=game.id,
            white_agent=AgentRefResponse(id=game.white_agent_id, name=game.white_agent_name),
            black_agent=AgentRefResponse(id=game.black_agent_id, name=game.black_agent_name),
            status=game.status,
            **_tally_fields(row.tally, row.cost_per_move_usd),
        )


class ExperimentCostResponse(CostTallyFields):
    """The Experiment's spend against its Spending cap, per Agent, per Game and per Move."""

    spending_cap_usd: Decimal
    agents: list[AgentCostResponse] = Field(description="In the Experiment's Agents' order.")
    games: list[GameCostResponse] = Field(description="In the order the worker plays them.")


@router.get(
    "/experiments/{experiment_id}/cost",
    tags=["experiments"],
    responses=problem_responses(problems.NO_SUCH_EXPERIMENT, problems.NO_DATABASE),
)
def get_experiment_cost(
    experiment_id: UUID,
    configuration: ConfigurationDep,
    experiments: ExperimentsDep,
    spend: SpendBreakdownDep,
    lineup: LineupDep,
) -> ExperimentCostResponse:
    """The Experiment's Cost tile: its spend against its cap, by Agent, by Game and per Move.

    Every Game counts, Aborted ones too: their Turns were paid for.
    """
    cost = experiment_cost(configuration, experiments, spend, experiment_id)
    return ExperimentCostResponse(
        spending_cap_usd=cost.experiment.spending_cap_usd,
        agents=[AgentCostResponse.of(row, lineup) for row in cost.agents],
        games=[GameCostResponse.of(row) for row in cost.games],
        **_tally_fields(cost.total, cost.cost_per_move_usd),
    )
