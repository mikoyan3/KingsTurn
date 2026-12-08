"""Experiments and Games: list the configuration, start a Game, read a Game with its trace."""

from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID

import chess
from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, ConfigDict, Field, PrivateAttr, computed_field

from kingsturn.application.game_queue import queue_single_game
from kingsturn.application.game_read_model import (
    GameReadModel,
    InfrastructureEventReadModel,
    ModelCallReadModel,
    ToolCallReadModel,
    TurnInProgressReadModel,
    TurnReadModel,
)
from kingsturn.application.ports.games import ConfigurationRepository, GameRepository
from kingsturn.domain.chess_rules import IllegalMoveKind
from kingsturn.domain.games import GameSeats, GameStatus
from kingsturn.domain.harness import Agent, HarnessVersion, TurnBudget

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

    @classmethod
    def of(cls, budget: TurnBudget) -> "TurnBudgetResponse":
        return cls(
            max_model_calls=budget.max_model_calls,
            max_output_tokens=budget.max_output_tokens,
            max_illegal_move_attempts=budget.max_illegal_move_attempts,
            max_malformed_tool_calls=budget.max_malformed_tool_calls,
            max_note_chars=budget.max_note_chars,
        )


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
    def of(cls, version: HarnessVersion) -> "HarnessVersionResponse":
        return cls(
            id=version.id,
            name=version.name,
            system_prompt=version.system_prompt,
            turn_message_template=version.turn_message_template,
            no_tool_call_reminder=version.no_tool_call_reminder,
            tool_set=version.tool_set,
            tool_call_protocol=str(version.tool_call_protocol),
            temperature=version.temperature,
            reasoning_effort=version.reasoning_effort,
            turn_budget=TurnBudgetResponse.of(version.turn_budget),
        )


class AgentResponse(_Response):
    """A Model plus a Harness version."""

    id: UUID
    name: str
    model: str
    harness_version: HarnessVersionResponse

    @classmethod
    def of(cls, agent: Agent) -> "AgentResponse":
        return cls(
            id=agent.id,
            name=agent.name,
            model=agent.model,
            harness_version=HarnessVersionResponse.of(agent.harness),
        )


class ExperimentResponse(_Response):
    """An Experiment and the Agents it includes."""

    id: UUID
    name: str
    opening_suite: str = Field(
        description="The version of the Opening suite its Game pairs start from "
        "(docs/thesis/experiments.md)."
    )
    spending_cap_usd: Decimal = Field(
        description="The Experiment's Spending cap on model-token spend, USD (a decimal string). "
        "No Game of it starts if its spend so far plus the Game's estimate would exceed it."
    )
    agents: list[AgentResponse]


class StartGameRequest(BaseModel):
    """Who plays whom. Both Agents must belong to the Experiment; they may be the same Agent."""

    experiment_id: UUID
    white_agent_id: UUID
    black_agent_id: UUID


class GameCreatedResponse(BaseModel):
    """The Game that was queued. Poll ``GET /api/games/{id}`` for its progress."""

    id: UUID
    status: str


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
    cost_usd: Decimal | None
    """USD, from token counts x Price table. ``null`` when the Model had no price in the table."""
    price_table_version: str | None
    """Which Price table version priced this call (``null`` exactly when ``cost_usd`` is)."""

    @classmethod
    def of(cls, call: ModelCallReadModel) -> "ModelCallResponse":
        return cls(
            sequence=call.sequence,
            raw_request=call.raw_request,
            raw_response=call.raw_response,
            input_tokens=call.input_tokens,
            output_tokens=call.output_tokens,
            reasoning_tokens=call.reasoning_tokens,
            latency_ms=call.latency_ms,
            retries=call.retries,
            finish_reason=call.finish_reason,
            nul_replaced=call.nul_replaced,
            cost_usd=call.cost_usd,
            price_table_version=call.price_table_version,
        )


_ILLEGAL_MOVE_KIND_NOTES = {
    IllegalMoveKind.ALREADY_PLAYED: "names a move already played in this Game; takes precedence",
}
"""What the API docs add to a kind's name where it needs more than the name (#106)."""


def _illegal_move_kind_description() -> str:
    """The Illegal move kind field's OpenAPI description, listing every value of the enumeration."""
    names = [
        f"``{kind}``"
        + (f" ({_ILLEGAL_MOVE_KIND_NOTES[kind]})" if kind in _ILLEGAL_MOVE_KIND_NOTES else "")
        for kind in IllegalMoveKind
    ]
    listed = ", ".join(names[:-1]) + " or " + names[-1]
    return (
        "Why the move was rejected, when ``validity`` is ``illegal_move``: one of "
        f"{listed}. ``null`` for accepted moves, other tools, and calls recorded before this field "
        "existed."
    )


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
    illegal_move_kind: str | None = Field(description=_illegal_move_kind_description())
    notation_mismatch: bool | None
    """On the call that submitted an accepted move: ``true`` when a SAN capture (``x``), check
    (``+``) or mate (``#``) sign in the text contradicts the board, ``false`` when none does (an
    omitted sign is never a mismatch; UCI has none). The move is accepted either way and the Turn's
    move is the one actually played (ADR-0020). ``null`` for rejected moves, other tools, and
    calls recorded before this field existed."""

    @classmethod
    def of(cls, call: ToolCallReadModel) -> "ToolCallResponse":
        return cls(
            sequence=call.sequence,
            model_call_sequence=call.model_call_sequence,
            call_id=call.call_id,
            name=call.name,
            arguments=call.arguments,
            result=call.result,
            validity=str(call.validity),
            nul_replaced=call.nul_replaced,
            illegal_move_kind=None
            if call.illegal_move_kind is None
            else str(call.illegal_move_kind),
            notation_mismatch=call.notation_mismatch,
        )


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

    @classmethod
    def of(cls, event: InfrastructureEventReadModel) -> "InfrastructureEventResponse":
        return cls(
            sequence=event.sequence,
            model_call_sequence=event.model_call_sequence,
            kind=str(event.kind),
            message=event.message,
            status_code=event.status_code,
            retry_after_seconds=event.retry_after_seconds,
            latency_ms=event.latency_ms,
            possibly_billed=event.possibly_billed,
            raw_request=event.raw_request,
            raw_response=event.raw_response,
            nul_replaced=event.nul_replaced,
        )


class TurnResponse(_Response):
    """One Turn and its full trace."""

    ply: int
    color: str
    agent_id: UUID
    fen_before: str
    turn_message: str
    note_received: str | None = Field(
        description="The Note shown at the end of this Turn message: the one the same Agent's "
        "previous Turn left with write_note (#23). Null without one."
    )
    note_written: str | None = Field(
        description="The Note this Turn left for the Agent's next Turn (the last write_note), "
        "after any truncation. Null if it wrote none."
    )
    note_truncated: bool | None = Field(
        description="Whether note_written was cut to the Turn budget's Note length. Null if this "
        "Turn wrote no Note."
    )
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
    _cost_usd: Decimal | None = PrivateAttr(default=None)

    # mypy rejects a decorator stacked on @property; Pydantic documents this exact ignore.
    @computed_field  # type: ignore[prop-decorator]
    @property
    def cost_usd(self) -> Decimal | None:
        """Total USD of this Turn's model calls.

        ``null`` if any model call is unpriced: an incomplete sum is not a total. A Turn with no
        model calls costs ``0``. Money is serialized as a decimal string (no float rounding).
        """
        return self._cost_usd

    @classmethod
    def of(cls, turn: TurnReadModel) -> "TurnResponse":
        response = cls(
            ply=turn.ply,
            color=turn.color,
            agent_id=turn.agent_id,
            fen_before=turn.fen_before,
            turn_message=turn.turn_message,
            note_received=turn.note_received,
            note_written=turn.note_written,
            note_truncated=turn.note_truncated,
            outcome=str(turn.outcome),
            move_uci=turn.move_uci,
            move_san=turn.move_san,
            forfeit_reason=None if turn.forfeit_reason is None else str(turn.forfeit_reason),
            model_call_count=turn.model_call_count,
            illegal_move_attempts=turn.illegal_move_attempts,
            malformed_tool_calls=turn.malformed_tool_calls,
            input_tokens=turn.input_tokens,
            output_tokens=turn.output_tokens,
            reasoning_tokens=turn.reasoning_tokens,
            model_calls=[ModelCallResponse.of(call) for call in turn.model_calls],
            tool_calls=[ToolCallResponse.of(call) for call in turn.tool_calls],
            infrastructure_events=[
                InfrastructureEventResponse.of(event) for event in turn.infrastructure_events
            ],
        )
        response._cost_usd = turn.cost_usd
        return response


class TurnInProgressResponse(_Response):
    """The Turn being played in a running Game, as far as it has got.

    Who is playing it, how many model calls it has made and its tool calls so far, as the Game
    viewer lists them while it waits. Not a Turn: it is not in ``turns`` or any total, and once the
    Turn ends it is served there in full, with its model calls.
    """

    ply: int
    color: str
    agent_id: UUID
    model_call_count: int
    tool_calls: list[ToolCallResponse]

    @classmethod
    def of(cls, turn: TurnInProgressReadModel) -> "TurnInProgressResponse":
        return cls(
            ply=turn.ply,
            color=turn.color,
            agent_id=turn.agent_id,
            model_call_count=turn.model_call_count,
            tool_calls=[ToolCallResponse.of(call) for call in turn.tool_calls],
        )


class GameAgentResponse(_Response):
    id: UUID
    name: str
    model: str

    @classmethod
    def of(cls, agent: Agent) -> "GameAgentResponse":
        return cls(id=agent.id, name=agent.name, model=agent.model)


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
    seed: int | None = Field(
        description="The sampling seed drawn when the Game was queued, sent with its model calls "
        "where the Provider accepts one. ``null`` for Games queued before seeds existed."
    )
    turns: list[TurnResponse]
    turn_in_progress: TurnInProgressResponse | None = Field(
        description="The Turn being played while the Game is ``running``, with its tool calls so "
        "far; ``null`` before the first model call of a Turn and once the Game is over."
    )
    _cost_usd: Decimal | None = PrivateAttr(default=None)
    _price_table_versions: list[str] = PrivateAttr(default_factory=list)

    # mypy rejects a decorator stacked on @property; Pydantic documents this exact ignore.
    @computed_field  # type: ignore[prop-decorator]
    @property
    def cost_usd(self) -> Decimal | None:
        """Total USD of the Game: the sum of its Turn totals.

        ``null`` if any model call in the Game is unpriced (a Model missing from the Price table),
        so a partial sum is never mistaken for the Game's cost. Per-call and per-Turn costs stay
        readable; ``price_table_versions`` says which versions produced them.
        """
        return self._cost_usd

    # mypy rejects a decorator stacked on @property; Pydantic documents this exact ignore.
    @computed_field  # type: ignore[prop-decorator]
    @property
    def price_table_versions(self) -> list[str]:
        """The distinct Price table versions used by this Game's priced model calls, sorted."""
        return self._price_table_versions

    @classmethod
    def of(cls, game: GameReadModel) -> "GameResponse":
        """The response of a Game read model: every value is the read model's, none is computed."""
        response = cls(
            id=game.id,
            experiment_id=game.experiment_id,
            white_agent=GameAgentResponse.of(game.white),
            black_agent=GameAgentResponse.of(game.black),
            start_fen=game.start_fen,
            status=str(game.status),
            result=game.result,
            termination=None if game.termination is None else str(game.termination),
            forfeit_reason=None if game.forfeit_reason is None else str(game.forfeit_reason),
            pgn=game.pgn,
            started_at=game.started_at,
            finished_at=game.finished_at,
            seed=game.seed,
            turns=[TurnResponse.of(turn) for turn in game.turns],
            turn_in_progress=None
            if game.turn_in_progress is None
            else TurnInProgressResponse.of(game.turn_in_progress),
        )
        response._cost_usd = game.cost_usd
        response._price_table_versions = game.price_table_versions
        return response


def _configuration(request: Request) -> ConfigurationRepository:
    """The configuration repository the app was built with, or 503 without a database (main.py)."""
    configuration: ConfigurationRepository | None = request.app.state.configuration_repository
    if configuration is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "No database is configured.")
    return configuration


def _game_repository(request: Request) -> GameRepository:
    """The Game repository the app was built with, or 503 if it has no database (see main.py)."""
    games: GameRepository | None = request.app.state.game_repository
    if games is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "No database is configured.")
    return games


@router.get("/experiments")
def list_experiments(request: Request) -> list[ExperimentResponse]:
    """Every Experiment with its Agents and their Harness versions."""
    experiments = _configuration(request).list_experiments()
    return [
        ExperimentResponse(
            id=experiment.id,
            name=experiment.name,
            opening_suite=experiment.opening_suite,
            spending_cap_usd=experiment.spending_cap_usd,
            agents=[AgentResponse.of(agent) for agent in experiment.agents],
        )
        for experiment in experiments
    ]


# A plain ``def``: FastAPI runs it in its threadpool, so its synchronous database work never blocks
# the event loop the Game worker shares (#148).
@router.post("/games", status_code=status.HTTP_201_CREATED)
def start_game(body: StartGameRequest, request: Request) -> GameCreatedResponse:
    """Queue a Game between two Agents of an Experiment and return at once.

    The Game is recorded as ``queued``; a background worker in the API process plays queued Games
    one at a time (``queued``, ``running``, then ``finished`` or ``aborted``). Every Turn is stored
    as it ends, so ``GET /api/games/{id}`` shows the Game's progress while it runs. A Turn
    forfeited by exceeding its Turn budget loses the Game; a Provider that stays unavailable, or an
    internal error while a Turn is played, aborts it without a result.
    """
    configuration = _configuration(request)
    dependencies = request.app.state.dependencies
    if dependencies.model_client is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "No model client is configured.")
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
    game_id = queue_single_game(
        _game_repository(request),
        GameSeats(body.experiment_id, white, black, chess.STARTING_FEN),
        queued_at=datetime.now(UTC),
        seed=dependencies.seed_source,
    )
    return GameCreatedResponse(id=game_id, status=str(GameStatus.QUEUED))


@router.get("/games/{game_id}")
def get_game(game_id: UUID, request: Request) -> GameResponse:
    """A Game with its result, PGN and every Turn's full trace.

    Costs (USD, decimal strings): each model call has ``cost_usd`` and ``price_table_version``,
    each Turn a total, and the Game a total. A total is ``null`` if any model call it covers is
    unpriced. Price table v1 is unverified (docs/thesis/experiments.md).
    """
    game = _game_repository(request).read_game(game_id)
    if game is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such Game.")
    return GameResponse.of(game)
