"""An Experiment's results: the leaderboard and the head-to-head matrix (#31, product design §5).

Computed from the Experiment's finished Games each time they are asked for; nothing is stored.
"""

from collections.abc import Iterable
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter
from pydantic import BaseModel, Field

from kingsturn.adapters.http import problems
from kingsturn.adapters.http.dependencies import LineupDep, ResultsDep
from kingsturn.adapters.http.model_names import ModelDisplayName, ModelShortName, model_names
from kingsturn.adapters.http.problems import problem_responses
from kingsturn.application.experiment_results import (
    TOP_TOOL_SEQUENCES,
    HeadToHead,
    LeaderboardRow,
    ToolSequence,
    experiment_results,
)
from kingsturn.application.ports.experiment_results import ExperimentAgent, MoveNumberPlay
from kingsturn.domain.game_phases import ENDGAME_MAX_PIECES, OPENING_LAST_MOVE, GamePhase
from kingsturn.domain.lineup import LineupModel
from kingsturn.domain.move_quality import MoveClass
from kingsturn.domain.ratings import PROVISIONAL_BELOW_GAMES, Rating

router = APIRouter(tags=["experiments"])


class ResultsAgentResponse(BaseModel):
    """An Agent of the Experiment: its id, its name and its Model."""

    id: UUID
    name: str
    model: str = Field(description="The Model it plays with, so no client reads it from the name.")
    model_display_name: ModelDisplayName
    model_short_name: ModelShortName

    @classmethod
    def of(cls, agent: ExperimentAgent, lineup: Iterable[LineupModel]) -> "ResultsAgentResponse":
        return cls(
            id=agent.id,
            name=agent.name,
            model=agent.model,
            **model_names(agent.model, lineup),
        )


class RatingResponse(BaseModel):
    """A Bradley-Terry Rating on the Elo scale (Experiment mean 1500), with its 95% interval."""

    rating: float
    lower: float = Field(description="Lower end of the 95% bootstrap interval (Game pairs).")
    upper: float = Field(description="Upper end of the 95% bootstrap interval (Game pairs).")
    is_provisional: bool = Field(
        description=f"Fewer than {PROVISIONAL_BELOW_GAMES} finished Games."
    )

    @classmethod
    def of(cls, rating: Rating) -> "RatingResponse":
        return cls(
            rating=rating.rating,
            lower=rating.lower,
            upper=rating.upper,
            is_provisional=rating.is_provisional,
        )


class ToolSequenceResponse(BaseModel):
    """A sequence of tool calls in one Turn and how many of the Agent's Turns made it."""

    tools: list[str] = Field(description="Tool names in call order; empty for no tool call.")
    turns: int

    @classmethod
    def of(cls, sequence: ToolSequence) -> "ToolSequenceResponse":
        return cls(tools=list(sequence.tools), turns=sequence.turns)


class MoveNumberResponse(BaseModel):
    """An Agent's Turns on one move number and the Illegal move attempts made in them."""

    move_number: int = Field(description="The move number of the position before the Turn.")
    turns: int
    illegal_move_attempts: int

    @classmethod
    def of(cls, play: MoveNumberPlay) -> "MoveNumberResponse":
        return cls(
            move_number=play.move_number,
            turns=play.turns,
            illegal_move_attempts=play.illegal_move_attempts,
        )


class LeaderboardRowResponse(BaseModel):
    """One Agent's line on the leaderboard, over the Experiment's finished Games.

    A rate is ``null`` when there is nothing to divide by (no Turns, or no judged Moves).
    """

    agent: ResultsAgentResponse
    games: int
    wins: int
    draws: int
    losses: int
    score: float = Field(description="Points: a win is 1, a draw 1/2.")
    forfeits: int = Field(description="Games this Agent lost by a Forfeit.")
    turns: int = Field(description="Its Turns in the finished Games.")
    rating: RatingResponse
    accuracy: float | None = Field(
        description="Mean per-move Accuracy (0-100) of its judged Moves."
    )
    average_centipawn_loss: float | None
    blunders_per_100_moves: float | None
    illegal_move_attempts_per_100_turns: float | None
    malformed_tool_calls_per_100_turns: float | None
    tool_calls_per_turn: float | None = Field(description="Skipped tool calls are not counted.")
    tool_calls_per_turn_by_tool: dict[str, float] = Field(
        description="Its calls of each Tool per Turn, by the name the Model called (Malformed "
        "calls too, so a Tool the Harness lacks can appear); only names it called, skipped calls "
        "not counted."
    )
    tool_sequences: list[ToolSequenceResponse] = Field(
        description=f"Its {TOP_TOOL_SEQUENCES} most common sequences of tool calls in a Turn, "
        "most Turns first, ties by name. Skipped calls are left out."
    )
    illegal_move_attempts_by_move_number: list[MoveNumberResponse] = Field(
        description="Its Turns and Illegal move attempts on each move number it played, lowest "
        "first: the rate per Turn on a move number shows whether it loses track of the board as "
        "the Game goes on."
    )
    cost_per_move_usd: Decimal | None = Field(
        description="Its model calls' cost over its Moves (a decimal string); ``null`` if any "
        "call has no price."
    )
    latency_per_turn_ms: float | None = Field(description="Model-call latency summed per Turn.")
    move_classes: dict[MoveClass, int] = Field(
        description="How many of its judged Moves fell in each move class."
    )
    accuracy_by_phase: dict[GamePhase, float | None] = Field(
        description="Mean Accuracy of its judged Moves in each phase of the Game, by the position "
        f"before the Move: endgame with at most {ENDGAME_MAX_PIECES} queens, rooks, bishops and "
        f"knights left, else opening to move {OPENING_LAST_MOVE}, else middlegame. ``null`` for a "
        "phase with no judged Move."
    )

    @classmethod
    def of(cls, row: LeaderboardRow, lineup: Iterable[LineupModel]) -> "LeaderboardRowResponse":
        return cls(
            agent=ResultsAgentResponse.of(row.agent, lineup),
            games=row.record.games,
            wins=row.record.wins,
            draws=row.record.draws,
            losses=row.record.losses,
            score=row.record.score,
            forfeits=row.forfeits,
            turns=row.turns,
            rating=RatingResponse.of(row.rating),
            accuracy=row.accuracy,
            average_centipawn_loss=row.average_centipawn_loss,
            blunders_per_100_moves=row.blunders_per_100_moves,
            illegal_move_attempts_per_100_turns=row.illegal_move_attempts_per_100_turns,
            malformed_tool_calls_per_100_turns=row.malformed_tool_calls_per_100_turns,
            tool_calls_per_turn=row.tool_calls_per_turn,
            tool_calls_per_turn_by_tool=dict(row.tool_calls_per_turn_by_tool),
            tool_sequences=[ToolSequenceResponse.of(sequence) for sequence in row.tool_sequences],
            illegal_move_attempts_by_move_number=[
                MoveNumberResponse.of(play) for play in row.illegal_move_attempts_by_move_number
            ],
            cost_per_move_usd=row.cost_per_move_usd,
            latency_per_turn_ms=row.latency_per_turn_ms,
            move_classes=dict(row.move_classes),
            accuracy_by_phase=dict(row.accuracy_by_phase),
        )


class HeadToHeadResponse(BaseModel):
    """One cell of the head-to-head matrix: ``agent_id``'s results against ``opponent_id``."""

    agent_id: UUID
    opponent_id: UUID
    wins: int
    draws: int
    losses: int

    @classmethod
    def of(cls, cell: HeadToHead) -> "HeadToHeadResponse":
        return cls(
            agent_id=cell.agent_id,
            opponent_id=cell.opponent_id,
            wins=cell.record.wins,
            draws=cell.record.draws,
            losses=cell.record.losses,
        )


class ExperimentResultsResponse(BaseModel):
    """The leaderboard (best Rating first) and the head-to-head cells of every pairing played."""

    leaderboard: list[LeaderboardRowResponse]
    head_to_head: list[HeadToHeadResponse]
    games_awaiting_evaluation: int = Field(
        description="Finished Games with no Evaluation set yet: their move quality is not in the "
        "leaderboard. The worker evaluates each Game just after it finishes."
    )


@router.get(
    "/experiments/{experiment_id}/results",
    responses=problem_responses(problems.NO_SUCH_EXPERIMENT, problems.NO_DATABASE),
)
def get_experiment_results(
    experiment_id: UUID, results: ResultsDep, lineup: LineupDep
) -> ExperimentResultsResponse:
    """The Experiment's leaderboard and head-to-head matrix, from its finished Games.

    Ratings are Bradley-Terry fitted to all finished Games at once (a draw is half a win, a
    Forfeit a loss), on the Elo scale with the Experiment's mean at 1500 and a 95% interval from
    resampling Game pairs. Move quality comes from each Game's oldest Evaluation set. Aborted Games
    are not counted.
    """
    computed = experiment_results(results, experiment_id)
    return ExperimentResultsResponse(
        leaderboard=[LeaderboardRowResponse.of(row, lineup) for row in computed.leaderboard],
        head_to_head=[HeadToHeadResponse.of(cell) for cell in computed.head_to_head],
        games_awaiting_evaluation=computed.games_awaiting_evaluation,
    )
