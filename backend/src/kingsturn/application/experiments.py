"""Creating an Experiment (#30, product design §2).

The researcher names the Experiment, picks its Agents as Model x Harness version pairs, its
Opening suite and its Spending cap. Agents are made here, not on a screen of their own: a pair that
already has an Agent reuses it, so an Agent's Games stay together across Experiments.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from decimal import Decimal
from uuid import uuid4

from kingsturn.application.game_queue import CannotSchedule
from kingsturn.application.ports.clock import Clock
from kingsturn.application.ports.experiments import (
    AgentChoice,
    ExperimentRepository,
    NewExperiment,
)
from kingsturn.application.ports.games import ExperimentReadModel
from kingsturn.application.spending_guard import SpendEstimate, SpendingGuard
from kingsturn.domain.games import schedule_round_robin
from kingsturn.domain.lineup import LineupModel
from kingsturn.domain.opening_suite import UnknownOpeningSuite, opening_suite


class InvalidExperiment(Exception):  # noqa: N818 - domain wording
    """The draft cannot be stored as an Experiment; the message says why."""


@dataclass(frozen=True)
class ExperimentDraft:
    """What the researcher asked for: a name, the Agents, the Opening suite and the Spending cap."""

    name: str
    opening_suite: str
    spending_cap_usd: Decimal
    agents: tuple[AgentChoice, ...]


def check_experiment_draft(draft: ExperimentDraft, lineup: Sequence[LineupModel]) -> None:
    """Raise ``InvalidExperiment`` unless every part of the draft could be played.

    The Harness versions are checked by the repository, which reads them anyway, and the name by
    ``create_experiment``: an estimate needs none.
    """
    try:
        opening_suite(draft.opening_suite)
    except UnknownOpeningSuite:
        raise InvalidExperiment(f"There is no Opening suite {draft.opening_suite!r}.") from None
    known = {model.deployment for model in lineup}
    for choice in draft.agents:
        if choice.model not in known:
            raise InvalidExperiment(f"The Model {choice.model!r} is not in the Lineup.")
    if len(set(draft.agents)) != len(draft.agents):
        raise InvalidExperiment("Each Model x Harness version pair may be picked only once.")


def estimate_new_experiment(
    experiments: ExperimentRepository,
    guard: SpendingGuard,
    draft: ExperimentDraft,
    *,
    pairs: int,
    lineup: Sequence[LineupModel],
) -> SpendEstimate:
    """The pre-start estimate of a round-robin of ``pairs`` Game pairs, before ``draft`` exists.

    Storing nothing, it plans the Games ``POST /experiments/{id}/game-pairs`` would queue once the
    Experiment is created, with the Agents it would reuse or create, and estimates them like that
    route's estimate: the same numbers before and after creating. Raises ``InvalidExperiment``,
    ``CannotSchedule`` and ``UnknownHarnessVersion``.
    """
    check_experiment_draft(draft, lineup)
    experiment = ExperimentReadModel(
        id=uuid4(),  # a fresh id: an Experiment with no spend yet
        name=draft.name.strip(),
        agents=experiments.agents_for(draft.agents),
        opening_suite=draft.opening_suite,
        spending_cap_usd=draft.spending_cap_usd,
    )
    suite = opening_suite(draft.opening_suite)  # checked above
    try:
        planned = schedule_round_robin(experiment.id, experiment.agents, suite, pairs=pairs)
    except ValueError as error:
        raise CannotSchedule(str(error)) from error
    return guard.estimate(experiment, planned)


def create_experiment(
    experiments: ExperimentRepository,
    draft: ExperimentDraft,
    *,
    lineup: Sequence[LineupModel],
    now: Clock,
) -> ExperimentReadModel:
    """Store ``draft`` as a new Experiment, reusing or creating its Agents.

    Raises ``InvalidExperiment``, and the repository's ``ExperimentNameTaken`` and
    ``UnknownHarnessVersion``.
    """
    if not draft.name.strip():
        raise InvalidExperiment("An Experiment needs a name.")
    check_experiment_draft(draft, lineup)
    return experiments.add_experiment(
        NewExperiment(
            id=uuid4(),
            name=draft.name.strip(),
            created_at=now(),
            opening_suite=draft.opening_suite,
            spending_cap_usd=draft.spending_cap_usd,
            agents=draft.agents,
        )
    )
