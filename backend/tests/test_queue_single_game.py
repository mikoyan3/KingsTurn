"""Queueing one Game (``POST /api/games``, audit PY-12): the Experiment's and Agents' rules.

The application's ``queue_single_game`` checks the request against the Experiment, the way
``queue_game_pairs`` does for Game pairs, and raises the application's exceptions; the route only
calls it (#164). Runs on the in-memory Game repository and configuration.
"""

from datetime import UTC, datetime
from uuid import UUID, uuid4

import chess
import pytest

from game_seats import in_memory_seats
from in_memory_configuration import InMemoryConfiguration
from in_memory_games import InMemoryGameRepository
from kingsturn.application.game_queue import (
    AgentNotInExperiment,
    NoSuchAgent,
    queue_single_game,
)
from kingsturn.application.ports.experiments import NoSuchExperiment
from kingsturn.domain.games import GameStatus
from kingsturn.domain.harness import Agent

AT = datetime(2026, 12, 8, 12, 0, tzinfo=UTC)
SEATS = in_memory_seats()
WHITE, BLACK = SEATS.white, SEATS.black
OUTSIDER = Agent(id=uuid4(), name="Outsider", model="m", harness=WHITE.harness)


def queue(
    games: InMemoryGameRepository,
    *,
    experiment_id: UUID = SEATS.experiment_id,
    white: UUID = WHITE.id,
    black: UUID = BLACK.id,
) -> UUID:
    return queue_single_game(
        InMemoryConfiguration(outsiders=(OUTSIDER,)),
        games,
        experiment_id=experiment_id,
        white_agent_id=white,
        black_agent_id=black,
        queued_at=AT,
        seed=lambda: 7,
    )


def test_a_game_between_two_agents_of_the_experiment_is_queued_from_the_start_with_a_seed() -> None:
    games = InMemoryGameRepository()

    game_id = queue(games)

    game = games.read_game(game_id)
    assert game is not None
    assert game.status == GameStatus.QUEUED
    assert (game.experiment_id, game.white.id, game.black.id) == (
        SEATS.experiment_id,
        WHITE.id,
        BLACK.id,
    )
    assert (game.start_fen, game.seed) == (chess.STARTING_FEN, 7)


def test_an_agent_may_play_itself() -> None:
    games = InMemoryGameRepository()

    game = games.read_game(queue(games, black=WHITE.id))

    assert game is not None
    assert game.white.id == game.black.id == WHITE.id


def test_an_unknown_experiment_queues_nothing() -> None:
    games = InMemoryGameRepository()

    with pytest.raises(NoSuchExperiment):
        queue(games, experiment_id=uuid4())

    assert games.all_games() == []


@pytest.mark.parametrize("side", ["white", "black"])
def test_an_unknown_agent_queues_nothing(side: str) -> None:
    games = InMemoryGameRepository()

    with pytest.raises(NoSuchAgent):
        queue(games, **{side: uuid4()})

    assert games.all_games() == []


@pytest.mark.parametrize("side", ["white", "black"])
def test_an_agent_outside_the_experiment_queues_nothing(side: str) -> None:
    games = InMemoryGameRepository()

    with pytest.raises(AgentNotInExperiment):
        queue(games, **{side: OUTSIDER.id})

    assert games.all_games() == []
