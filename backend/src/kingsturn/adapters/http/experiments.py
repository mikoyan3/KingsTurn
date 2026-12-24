"""Experiments: list them, create one (#30, product design §2).

Agents are made here, not on a screen of their own: an Experiment names its Agents as Model x
Harness version pairs, and each pair reuses the Agent that already plays it or creates one.
The Experiment and Agent response models are in ``game_responses.py``.
"""

from collections.abc import Iterable
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Request, Response, status
from pydantic import BaseModel, Field, StringConstraints

from kingsturn.adapters.http import problems
from kingsturn.adapters.http.dependencies import (
    ClockDep,
    ConfigurationDep,
    ExperimentsDep,
    LineupDep,
    SpendingGuardDep,
)
from kingsturn.adapters.http.game_responses import ExperimentResponse, GameAgentResponse
from kingsturn.adapters.http.model_names import model_names
from kingsturn.adapters.http.pages import CursorQuery, LimitQuery, fetch_size, page
from kingsturn.adapters.http.problems import problem_responses
from kingsturn.adapters.http.queue import MAX_AGENTS, MAX_PAIRS, SpendEstimateResponse
from kingsturn.adapters.http.storable_text import WITHOUT_NUL
from kingsturn.application.experiments import (
    ExperimentDraft,
    create_experiment,
    estimate_new_experiment,
)
from kingsturn.application.game_queue import NoSuchExperiment
from kingsturn.application.ports.experiments import AgentChoice, GameDetails, GameSummary
from kingsturn.domain.experiments import MAX_EXPERIMENT_NAME_CHARS
from kingsturn.domain.games import GameStatus
from kingsturn.domain.lineup import LineupModel
from kingsturn.domain.opening_suite import DEFAULT_OPENING_SUITE
from kingsturn.domain.spending import DEFAULT_EXPERIMENT_SPENDING_CAP_USD

router = APIRouter(tags=["experiments"])

MAX_SPENDING_CAP_USD = Decimal(1000)
"""The highest Spending cap an Experiment may have: a guard against a typo, not a budget."""
_CENT = Decimal("0.01")
MAX_LISTED_NAME_CHARS = 200
"""The longest name of a Model or an Opening suite that is worth looking up in its list."""


class AgentChoiceRequest(BaseModel):
    """One Agent, picked as a Model of the Lineup x a Harness version."""

    model: str = Field(
        max_length=MAX_LISTED_NAME_CHARS,
        description="A Model of the Lineup, by its deployment name.",
    )
    harness_version_id: UUID


class ExperimentPlanRequest(BaseModel):
    """An Experiment's Agents, Opening suite and Spending cap."""

    agents: list[AgentChoiceRequest] = Field(
        min_length=1,
        max_length=MAX_AGENTS,
        description="Each Model x Harness version pair once. A pair that already has an Agent "
        "reuses it; a new pair creates one named ``<model> · <harness version name>``.",
    )
    opening_suite: str = Field(
        default=DEFAULT_OPENING_SUITE,
        max_length=MAX_LISTED_NAME_CHARS,
        description="The Opening suite's version, e.g. ``v1``.",
    )
    spending_cap_usd: Decimal = Field(
        default=DEFAULT_EXPERIMENT_SPENDING_CAP_USD,
        gt=0,
        le=MAX_SPENDING_CAP_USD,
        decimal_places=2,
        description="The Experiment's Spending cap, USD (a decimal string, cents at most).",
    )

    def to_draft(self, name: str = "") -> ExperimentDraft:
        return ExperimentDraft(
            name=name,
            opening_suite=self.opening_suite,
            # In cents, as the column stores it, so an estimate shows the cap as it will be stored.
            spending_cap_usd=self.spending_cap_usd.quantize(_CENT),
            agents=tuple(
                AgentChoice(model=agent.model, harness_version_id=agent.harness_version_id)
                for agent in self.agents
            ),
        )


class NewExperimentRequest(ExperimentPlanRequest):
    """A new Experiment: its name, Agents, Opening suite and Spending cap."""

    name: Annotated[
        str,
        StringConstraints(min_length=1, max_length=MAX_EXPERIMENT_NAME_CHARS, pattern=WITHOUT_NUL),
    ]


class NewExperimentEstimateRequest(ExperimentPlanRequest):
    """An Experiment not yet created, and how many Game pairs per pairing to estimate."""

    pairs: int = Field(ge=1, le=MAX_PAIRS, description="Game pairs per pairing of two Agents.")


@router.get(
    "/experiments", responses=problem_responses(problems.INVALID_CURSOR, problems.NO_DATABASE)
)
def list_experiments(
    configuration: ConfigurationDep,
    lineup: LineupDep,
    request: Request,
    response: Response,
    limit: LimitQuery = None,
    cursor: CursorQuery = None,
) -> list[ExperimentResponse]:
    """The Experiments with their Agents and Harness versions, oldest first.

    Every one without ``limit``; with it, a page, and a ``Link`` header to the next (ADR-0031).
    """
    experiments = page(
        configuration.list_experiments(after=cursor, limit=fetch_size(limit)),
        limit,
        id_of=lambda experiment: experiment.id,
        request=request,
        response=response,
    )
    return [ExperimentResponse.of(experiment, lineup) for experiment in experiments]


@router.get(
    "/experiments/{experiment_id}",
    responses=problem_responses(problems.NO_SUCH_EXPERIMENT, problems.NO_DATABASE),
)
def get_experiment(
    experiment_id: UUID, configuration: ConfigurationDep, lineup: LineupDep
) -> ExperimentResponse:
    """One Experiment, as the list shows it: Agents, Games by status, spend and status."""
    experiment = configuration.get_experiment(experiment_id)
    if experiment is None:
        raise NoSuchExperiment(experiment_id)
    return ExperimentResponse.of(experiment, lineup)


class AgentRefResponse(BaseModel):
    """An Agent named in a list: its id and name."""

    id: UUID
    name: str


class GameSummaryResponse(BaseModel):
    """One Game in a few words. ``GET /api/games/{id}`` has the whole Game."""

    id: UUID
    white_agent: GameAgentResponse
    black_agent: GameAgentResponse
    status: GameStatus
    result: str | None = Field(description="``1-0``, ``0-1`` or ``1/2-1/2``; ``null`` until over.")
    termination: str | None = Field(description="How it ended, e.g. ``checkmate``.")

    @classmethod
    def of(cls, game: GameSummary, lineup: Iterable[LineupModel]) -> "GameSummaryResponse":
        return cls(
            id=game.id,
            white_agent=GameAgentResponse(
                id=game.white_agent_id,
                name=game.white_agent_name,
                model=game.white_agent_model,
                **model_names(game.white_agent_model, lineup),
            ),
            black_agent=GameAgentResponse(
                id=game.black_agent_id,
                name=game.black_agent_name,
                model=game.black_agent_model,
                **model_names(game.black_agent_model, lineup),
            ),
            status=game.status,
            result=game.result,
            termination=game.termination,
        )


_ACCURACY = (
    "The mean Accuracy (0 to 100) of {side}'s Moves, from the Game's oldest Evaluation set, as the "
    "leaderboard's. ``null`` until the Referee has judged the Game, and if {side} made no Move."
)


class ExperimentGameResponse(GameSummaryResponse):
    """One Game in an Experiment's Games list, with what a mini match shows of it (#217)."""

    fen: str = Field(
        description="The position after its last stored Move (its final position once it is over); "
        "the starting position before the first."
    )
    forfeit_reason: str | None = Field(
        description="Which Turn budget limit the losing side exceeded, e.g. "
        "``illegal_move_limit``, when ``termination`` is ``forfeit``."
    )
    pair: int | None = Field(
        description="The number of its Game pair in the Experiment, from 1; both Games of a pair "
        "have the same. Derived, not stored: two Games queued next to each other from the same "
        "position with swapped Agents. ``null`` for a Game that stands alone."
    )
    white_accuracy: float | None = Field(description=_ACCURACY.format(side="White"))
    black_accuracy: float | None = Field(description=_ACCURACY.format(side="Black"))
    winning_chances: list[float] | None = Field(
        description="White's Winning chances (-1 to +1) after each Move, to four decimals, from "
        "the same Evaluation set. ``null`` until the Referee has judged the Game."
    )

    @classmethod
    def of_details(
        cls, game: GameDetails, lineup: Iterable[LineupModel]
    ) -> "ExperimentGameResponse":
        judgement = game.judgement
        return cls(
            **dict(GameSummaryResponse.of(game.summary, lineup)),
            fen=game.fen,
            forfeit_reason=game.forfeit_reason,
            pair=game.pair,
            white_accuracy=judgement and judgement.white_accuracy,
            black_accuracy=judgement and judgement.black_accuracy,
            winning_chances=judgement and list(judgement.winning_chances),
        )


@router.get(
    "/experiments/{experiment_id}/games",
    responses=problem_responses(
        problems.NO_SUCH_EXPERIMENT, problems.INVALID_CURSOR, problems.NO_DATABASE
    ),
)
def list_experiment_games(
    experiment_id: UUID,
    experiments: ExperimentsDep,
    lineup: LineupDep,
    request: Request,
    response: Response,
    limit: LimitQuery = None,
    cursor: CursorQuery = None,
) -> list[ExperimentGameResponse]:
    """The Experiment's Games in the order the worker plays them: Agents, status, result, position,
    Game pair, and the Referee's judgement in short.

    Every one without ``limit``; with it, a page, and a ``Link`` header to the next (ADR-0031).
    """
    listed = experiments.list_game_details(experiment_id, after=cursor, limit=fetch_size(limit))
    if listed is None:
        raise NoSuchExperiment(experiment_id)
    games = page(
        listed, limit, id_of=lambda game: game.summary.id, request=request, response=response
    )
    return [ExperimentGameResponse.of_details(game, lineup) for game in games]


@router.post(
    "/experiments",
    status_code=status.HTTP_201_CREATED,
    responses=problem_responses(
        problems.INVALID_EXPERIMENT,
        problems.NO_SUCH_HARNESS_VERSION,
        problems.EXPERIMENT_NAME_TAKEN,
        problems.NO_DATABASE,
    ),
)
def new_experiment(
    body: NewExperimentRequest,
    experiments: ExperimentsDep,
    lineup: LineupDep,
    now: ClockDep,
) -> ExperimentResponse:
    """Create an Experiment, reusing or creating one Agent per Model x Harness version pair.

    422 for a Model outside the Lineup, an unknown Opening suite or a pair given twice; 404 if a
    Harness version does not exist; 409 if the name is taken.
    """
    created = create_experiment(experiments, body.to_draft(body.name), lineup=lineup, now=now)
    return ExperimentResponse.of(created, lineup)


@router.post(
    "/experiments/estimate",
    responses=problem_responses(
        problems.INVALID_EXPERIMENT,
        problems.NO_SUCH_HARNESS_VERSION,
        problems.CANNOT_SCHEDULE,
        problems.NO_DATABASE,
    ),
)
def estimate_new_experiment_pairs(
    body: NewExperimentEstimateRequest,
    experiments: ExperimentsDep,
    guard: SpendingGuardDep,
    lineup: LineupDep,
) -> SpendEstimateResponse:
    """The pre-start estimate of an Experiment not yet created: a round-robin of ``pairs`` Game
    pairs among its Agents, against its Spending cap and the global one. Stores nothing.

    The same numbers ``POST /api/experiments/{id}/game-pairs/estimate`` gives for the same
    round-robin once the Experiment exists.
    """
    estimate = estimate_new_experiment(
        experiments, guard, body.to_draft(), pairs=body.pairs, lineup=lineup
    )
    return SpendEstimateResponse.of(estimate)
