"""Who plays whom in the Game tests: the seeded Slice 1 Agents, with or without a database.

``postgres_seats`` seeds the database and reads the Agents back, as the Postgres adapter needs them
to exist. ``in_memory_seats`` builds the same Agents from the seed's constants, so the in-memory
adapter and the lifecycle tests run without any database.
"""

from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

import chess

from kingsturn.adapters.persistence import seed
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import SqlConfigurationRepository
from kingsturn.application.ports.games import GameRepository
from kingsturn.domain.games import GameSeats
from kingsturn.domain.harness import Agent, HarnessVersion, ToolCallProtocol, TurnBudget

START = chess.STARTING_FEN


@dataclass(frozen=True)
class Seats:
    """The Experiment a Game belongs to and the two Agents that play it."""

    experiment_id: UUID
    white: Agent
    black: Agent


def queue_one(
    games: GameRepository,
    *,
    experiment_id: UUID,
    white: Agent,
    black: Agent,
    start_fen: str,
    queued_at: datetime,
) -> UUID:
    """Queue one Game through the production path (``queue_games``) and return its id.

    Without a sampling seed, like a Game queued before seeds existed (#26).
    """
    [game_id] = games.queue_games(
        [GameSeats(experiment_id, white, black, start_fen)], queued_at=queued_at
    )
    return game_id


def postgres_seats(database: Database) -> Seats:
    """The seeded v1 Experiment and its Agents, read from the database."""
    seed.seed_slice_one(database)
    configuration = SqlConfigurationRepository(database)
    experiment = configuration.list_experiments()[0]  # the oldest: the v1 Experiment
    white, black = (configuration.get_agent(agent.id) for agent in experiment.agents)
    assert white is not None
    assert black is not None
    return Seats(experiment_id=experiment.id, white=white, black=black)


def in_memory_seats() -> Seats:
    """The same Experiment and Agents as ``postgres_seats``, built without a database."""
    harness = HarnessVersion(
        id=seed.HARNESS_VERSION_ID,
        name=seed.HARNESS_NAME,
        system_prompt=seed.SYSTEM_PROMPT,
        turn_message_template=seed.TURN_MESSAGE_TEMPLATE,
        no_tool_call_reminder=seed.NO_TOOL_CALL_REMINDER,
        tool_set="bare",
        tools=("submit_move",),
        tool_call_protocol=ToolCallProtocol.NATIVE,
        temperature=1.0,
        reasoning_effort=None,
        turn_budget=TurnBudget(
            max_model_calls=15,
            max_output_tokens=8000,
            max_illegal_move_attempts=3,
            max_malformed_tool_calls=3,
            max_note_chars=500,
        ),
    )

    def agent(model: str) -> Agent:
        return Agent(
            id=seed.AGENT_IDS[model],
            name=f"{model} · {seed.HARNESS_NAME}",
            model=model,
            harness=harness,
        )

    return Seats(
        experiment_id=seed.EXPERIMENT_ID,
        white=agent("gpt-4.1-mini"),
        black=agent("Llama-3.3-70B-Instruct"),
    )
