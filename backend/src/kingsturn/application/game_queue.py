"""Queueing Games (#26): Game pairs from the Experiment's Opening suite, each with its own seed.

The one place that turns a request ("N Game pairs among these Agents of this Experiment") into
queued Games. The seats come from the domain (``schedule_round_robin``); this module checks the
request against the Experiment, draws a seed per Game and queues the batch in one transaction, so
the worker plays it in order (ADR-0019).
"""

import hashlib
import secrets
from collections.abc import Callable, Sequence
from dataclasses import replace
from datetime import datetime
from uuid import UUID

import chess

from kingsturn.application.ports.games import (
    ConfigurationRepository,
    ExperimentReadModel,
    GameRepository,
    IdempotencyKey,
)
from kingsturn.domain.games import GameSeats, schedule_round_robin
from kingsturn.domain.opening_suite import UnknownOpeningSuite, opening_suite

SeedSource = Callable[[], int]


def draw_seed() -> int:
    """A sampling seed: a random non-negative 31-bit integer, which every Provider API accepts."""
    return secrets.randbelow(2**31)


class NoSuchExperiment(LookupError):  # noqa: N818 - domain wording
    """The Experiment to queue Games in does not exist."""


class NoSuchAgent(LookupError):  # noqa: N818 - domain wording
    """An Agent the request names does not exist."""


class CannotSchedule(ValueError):  # noqa: N818 - domain wording
    """The request names Agents or a count the queue cannot schedule; nothing was queued."""


class AgentNotInExperiment(CannotSchedule):
    """An Agent the request names is not one of the Experiment's Agents."""

    def __init__(self) -> None:
        super().__init__("Every Agent must belong to the Experiment.")


def queue_game_pairs(
    configuration: ConfigurationRepository,
    games: GameRepository,
    *,
    experiment_id: UUID,
    agent_ids: Sequence[UUID] | None,
    pairs: int,
    queued_at: datetime,
    seed: SeedSource = draw_seed,
    idempotency_key: str | None = None,
) -> list[UUID]:
    """Queue ``pairs`` Game pairs for every pairing of the Agents and return the Games' ids.

    ``agent_ids`` are Agents of the Experiment, at least two and each once, in the order their
    pairings are queued; ``None`` means all of the Experiment's Agents (a round-robin). Two Agents
    give just their own pairs. Positions come from the Experiment's Opening suite.

    With an ``idempotency_key`` already used for the same request, nothing is queued and the
    Games it queued are returned; used for another request, ``IdempotencyKeyReused`` (ADR-0031).
    """
    _, scheduled = plan_game_pairs(
        configuration, experiment_id=experiment_id, agent_ids=agent_ids, pairs=pairs
    )
    agents = "every Agent" if agent_ids is None else " ".join(str(a) for a in agent_ids)
    return games.queue_games(
        _seeded(scheduled, seed),
        queued_at=queued_at,
        idempotency=_idempotency(idempotency_key, "game-pairs", experiment_id, agents, pairs),
    )


def plan_game_pairs(
    configuration: ConfigurationRepository,
    *,
    experiment_id: UUID,
    agent_ids: Sequence[UUID] | None,
    pairs: int,
) -> tuple[ExperimentReadModel, list[GameSeats]]:
    """The Experiment and the seats ``queue_game_pairs`` would queue, in order, without seeds.

    Also what the pre-start estimate is made for (#27). Raises like ``queue_game_pairs``.
    """
    experiment = configuration.get_experiment(experiment_id)
    if experiment is None:
        raise NoSuchExperiment(experiment_id)
    members = {agent.id: agent for agent in experiment.agents}
    ids = list(members) if agent_ids is None else list(agent_ids)
    if len(set(ids)) != len(ids):
        raise CannotSchedule("Each Agent may be named only once.")
    if not set(ids) <= members.keys():
        raise AgentNotInExperiment
    try:
        suite = opening_suite(experiment.opening_suite)
    except UnknownOpeningSuite:
        raise CannotSchedule(
            f"The Experiment's Opening suite {experiment.opening_suite!r} does not exist."
        ) from None
    try:
        scheduled = schedule_round_robin(
            experiment_id, [members[agent_id] for agent_id in ids], suite, pairs=pairs
        )
    except ValueError as error:
        raise CannotSchedule(str(error)) from error
    return experiment, scheduled


def queue_single_game(
    configuration: ConfigurationRepository,
    games: GameRepository,
    *,
    experiment_id: UUID,
    white_agent_id: UUID,
    black_agent_id: UUID,
    queued_at: datetime,
    seed: SeedSource = draw_seed,
    idempotency_key: str | None = None,
) -> UUID:
    """Queue one Game from the standard start, with a fresh seed, and return its id.

    What ``POST /api/games`` does. Both Agents must belong to the Experiment; they may be the same
    Agent. Raises ``NoSuchExperiment``, ``NoSuchAgent`` or ``AgentNotInExperiment`` and then queues
    nothing. An ``idempotency_key`` works as in ``queue_game_pairs``.
    """
    members = configuration.experiment_agent_ids(experiment_id)
    if members is None:
        raise NoSuchExperiment(experiment_id)
    white = configuration.get_agent(white_agent_id)
    black = configuration.get_agent(black_agent_id)
    if white is None or black is None:
        raise NoSuchAgent
    if not {white.id, black.id} <= members:
        raise AgentNotInExperiment
    seats = GameSeats(experiment_id, white, black, chess.STARTING_FEN)
    [game_id] = games.queue_games(
        _seeded([seats], seed),
        queued_at=queued_at,
        idempotency=_idempotency(
            idempotency_key, "game", experiment_id, white_agent_id, black_agent_id
        ),
    )
    return game_id


def _idempotency(key: str | None, *request: object) -> IdempotencyKey | None:
    """The key with the fingerprint of the request it comes with: a SHA-256 of what was asked."""
    if key is None:
        return None
    asked = "\n".join(str(part) for part in request)
    return IdempotencyKey(key, hashlib.sha256(asked.encode()).hexdigest())


def _seeded(scheduled: Sequence[GameSeats], seed: SeedSource) -> list[GameSeats]:
    return [replace(seats, seed=seed()) for seats in scheduled]
