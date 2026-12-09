"""An Experiment's results: the leaderboard and the head-to-head matrix (#31, product design §5).

Computed from the Experiment's finished Games each time they are asked for; nothing is stored.
"""

from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter
from pydantic import BaseModel, Field

from kingsturn.adapters.http import problems
from kingsturn.adapters.http.dependencies import ResultsDep
from kingsturn.adapters.http.problems import problem_responses
from kingsturn.application.experiment_results import (
    HeadToHead,
    LeaderboardRow,
    experiment_results,
)
from kingsturn.application.ports.experiment_results import ExperimentAgent
from kingsturn.domain.move_quality import MoveClass
from kingsturn.domain.ratings import Rating

router = APIRouter(tags=["experiments"])


class ResultsAgentResponse(BaseModel):
    """An Agent of the Experiment: its id and name."""

    id: UUID
    name: str

    @classmethod
    def of(cls, agent: ExperimentAgent) -> "ResultsAgentResponse":
        return cls(id=agent.id, name=agent.name)


class RatingResponse(BaseModel):
    """A Bradley-Terry Rating on the Elo scale (Experiment mean 1500), with its 95% interval."""

    rating: float
    lower: float = Field(description="Lower end of the 95% bootstrap interval (Game pairs).")
    upper: float = Field(description="Upper end of the 95% bootstrap interval (Game pairs).")
    is_provisional: bool = Field(description="Fewer than 10 finished Games.")

    @classmethod
    def of(cls, rating: Rating) -> "RatingResponse":
        return cls(
            rating=rating.rating,
            lower=rating.lower,
            upper=rating.upper,
            is_provisional=rating.is_provisional,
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
    rating: RatingResponse
    accuracy: float | None = Field(
        description="Mean per-move Accuracy (0-100) of its judged Moves."
    )
    average_centipawn_loss: float | None
    blunders_per_100_moves: float | None
    illegal_move_attempts_per_100_turns: float | None
    malformed_tool_calls_per_100_turns: float | None
    tool_calls_per_turn: float | None = Field(description="Skipped tool calls are not counted.")
    cost_per_move_usd: Decimal | None = Field(
        description="Its model calls' cost over its Moves (a decimal string); ``null`` if any "
        "call has no price."
    )
    latency_per_turn_ms: float | None = Field(description="Model-call latency summed per Turn.")
    move_classes: dict[MoveClass, int] = Field(
        description="How many of its judged Moves fell in each move class."
    )

    @classmethod
    def of(cls, row: LeaderboardRow) -> "LeaderboardRowResponse":
        return cls(
            agent=ResultsAgentResponse.of(row.agent),
            games=row.record.games,
            wins=row.record.wins,
            draws=row.record.draws,
            losses=row.record.losses,
            score=row.record.score,
            forfeits=row.forfeits,
            rating=RatingResponse.of(row.rating),
            accuracy=row.accuracy,
            average_centipawn_loss=row.average_centipawn_loss,
            blunders_per_100_moves=row.blunders_per_100_moves,
            illegal_move_attempts_per_100_turns=row.illegal_move_attempts_per_100_turns,
            malformed_tool_calls_per_100_turns=row.malformed_tool_calls_per_100_turns,
            tool_calls_per_turn=row.tool_calls_per_turn,
            cost_per_move_usd=row.cost_per_move_usd,
            latency_per_turn_ms=row.latency_per_turn_ms,
            move_classes=dict(row.move_classes),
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
def get_experiment_results(experiment_id: UUID, results: ResultsDep) -> ExperimentResultsResponse:
    """The Experiment's leaderboard and head-to-head matrix, from its finished Games.

    Ratings are Bradley-Terry fitted to all finished Games at once (a draw is half a win, a
    Forfeit a loss), on the Elo scale with the Experiment's mean at 1500 and a 95% interval from
    resampling Game pairs. Move quality comes from each Game's oldest Evaluation set. Aborted Games
    are not counted.
    """
    computed = experiment_results(results, experiment_id)
    return ExperimentResultsResponse(
        leaderboard=[LeaderboardRowResponse.of(row) for row in computed.leaderboard],
        head_to_head=[HeadToHeadResponse.of(cell) for cell in computed.head_to_head],
        games_awaiting_evaluation=computed.games_awaiting_evaluation,
    )
