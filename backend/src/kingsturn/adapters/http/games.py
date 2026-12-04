"""Experiments and Games: list the configuration, start a Game, read a Game with its trace."""

from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, ConfigDict

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import (
    SqlConfigurationRepository,
    SqlGameRepository,
)
from kingsturn.adapters.persistence.tables import AgentRow, HarnessVersionRow
from kingsturn.application.game_runner import GameSetup, play_game

router = APIRouter(tags=["games"])


class _Response(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class TurnBudgetResponse(_Response):
    """The limits every Turn of this Harness version runs under."""

    max_model_calls: int
    max_output_tokens: int
    max_illegal_move_attempts: int
    max_malformed_tool_calls: int
    max_note_chars: int


class HarnessVersionResponse(_Response):
    """A frozen Harness version."""

    id: UUID
    name: str
    system_prompt: str
    turn_message_template: str
    no_tool_call_reminder: str
    tool_set: str
    tool_call_protocol: str
    temperature: float | None
    reasoning_effort: str | None
    turn_budget: TurnBudgetResponse

    @classmethod
    def of(cls, row: HarnessVersionRow) -> "HarnessVersionResponse":
        return cls.model_validate(
            {
                **{name: getattr(row, name) for name in cls.model_fields if name != "turn_budget"},
                "turn_budget": TurnBudgetResponse.model_validate(row),
            }
        )


class AgentResponse(_Response):
    """A Model plus a Harness version."""

    id: UUID
    name: str
    model: str
    harness_version: HarnessVersionResponse

    @classmethod
    def of(cls, row: AgentRow) -> "AgentResponse":
        return cls(
            id=row.id,
            name=row.name,
            model=row.model,
            harness_version=HarnessVersionResponse.of(row.harness_version),
        )


class ExperimentResponse(_Response):
    """An Experiment and the Agents it includes."""

    id: UUID
    name: str
    agents: list[AgentResponse]


class StartGameRequest(BaseModel):
    """Who plays whom. Both Agents must belong to the Experiment; they may be the same Agent."""

    experiment_id: UUID
    white_agent_id: UUID
    black_agent_id: UUID


class GameCreatedResponse(BaseModel):
    """The Game that was played."""

    id: UUID


class ModelCallResponse(_Response):
    """One model call, with its exact raw request and response."""

    sequence: int
    raw_request: str
    raw_response: str
    input_tokens: int
    output_tokens: int
    reasoning_tokens: int
    latency_ms: int
    retries: int
    finish_reason: str | None
    nul_replaced: bool


class ToolCallResponse(_Response):
    """One tool call, in order within the Turn."""

    sequence: int
    model_call_sequence: int
    call_id: str
    name: str
    arguments: str
    result: str
    validity: str
    nul_replaced: bool


class InfrastructureEventResponse(_Response):
    """A Provider or platform failure, never charged to the Agent."""

    sequence: int
    model_call_sequence: int | None
    kind: str
    message: str
    status_code: int | None
    retry_after_seconds: float | None
    latency_ms: int
    possibly_billed: bool
    raw_request: str | None
    raw_response: str | None
    nul_replaced: bool


class TurnResponse(_Response):
    """One Turn and its full trace."""

    ply: int
    color: str
    agent_id: UUID
    fen_before: str
    turn_message: str
    outcome: str
    move_uci: str | None
    move_san: str | None
    forfeit_reason: str | None
    model_call_count: int
    illegal_move_attempts: int
    malformed_tool_calls: int
    input_tokens: int
    output_tokens: int
    reasoning_tokens: int
    model_calls: list[ModelCallResponse]
    tool_calls: list[ToolCallResponse]
    infrastructure_events: list[InfrastructureEventResponse]


class GameAgentResponse(_Response):
    id: UUID
    name: str
    model: str


class GameResponse(_Response):
    """A Game: result, PGN, and every Turn with its trace."""

    id: UUID
    experiment_id: UUID
    white_agent: GameAgentResponse
    black_agent: GameAgentResponse
    start_fen: str
    status: str
    result: str | None
    termination: str | None
    forfeit_reason: str | None
    pgn: str | None
    started_at: datetime
    finished_at: datetime | None
    turns: list[TurnResponse]


def _database(request: Request) -> Database:
    database: Database | None = request.app.state.dependencies.database
    if database is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "No database is configured.")
    return database


@router.get("/experiments")
def list_experiments(request: Request) -> list[ExperimentResponse]:
    """Every Experiment with its Agents and their Harness versions."""
    rows = SqlConfigurationRepository(_database(request)).list_experiments()
    return [
        ExperimentResponse(
            id=row.id, name=row.name, agents=[AgentResponse.of(a) for a in row.agents]
        )
        for row in rows
    ]


@router.post("/games", status_code=status.HTTP_201_CREATED)
async def start_game(body: StartGameRequest, request: Request) -> GameCreatedResponse:
    """Play a Game between two Agents of an Experiment, to its end.

    Runs synchronously for now: the response arrives when the Game is over. A Turn forfeited by
    exceeding its Turn budget loses the Game; a Provider that stays unavailable, or an internal
    error while a Turn is played, aborts it without a result. Read the outcome and the full trace
    with ``GET /api/games/{id}``.
    """
    database = _database(request)
    dependencies = request.app.state.dependencies
    if dependencies.model_client is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "No model client is configured.")
    configuration = SqlConfigurationRepository(database)
    members = configuration.experiment_agent_ids(body.experiment_id)
    if members is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such Experiment.")
    white = configuration.get_agent(body.white_agent_id)
    black = configuration.get_agent(body.black_agent_id)
    if white is None or black is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such Agent.")
    if not {white.id, black.id} <= members:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Both Agents must belong to the Experiment."
        )
    game_id = await play_game(
        GameSetup(experiment_id=body.experiment_id, white=white, black=black),
        model_client=dependencies.model_client,
        tool_server=dependencies.tool_server,
        games=SqlGameRepository(database),
        now=lambda: datetime.now(UTC),
    )
    return GameCreatedResponse(id=game_id)


@router.get("/games/{game_id}")
def get_game(game_id: UUID, request: Request) -> GameResponse:
    """A Game with its result, PGN and every Turn's full trace."""
    row = SqlGameRepository(_database(request)).load_game(game_id)
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such Game.")
    return GameResponse.model_validate(row)
