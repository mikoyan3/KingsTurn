"""An Experiment's results: the leaderboard and the head-to-head matrix (#31, product design §5).

All rates are per 100 Moves or per 100 Turns (or per Turn), so Agents whose Games differ in length
are compared fairly. A rate is ``None`` when there is nothing to divide by.
"""

from collections.abc import Mapping
from dataclasses import dataclass, replace
from decimal import Decimal
from uuid import UUID

from kingsturn.application.game_queue import NoSuchExperiment
from kingsturn.application.ports.experiment_results import (
    NO_PLAY,
    AgentPlay,
    ExperimentAgent,
    ResultsRepository,
)
from kingsturn.domain.move_quality import MoveClass, MoveQualityTotals, totals
from kingsturn.domain.ratings import Rating, ScoredGame, rate

_PER_100 = 100
_NO_MOVES = totals(())


@dataclass(frozen=True)
class Record:
    """Wins, draws and losses; a draw scores half a point."""

    wins: int = 0
    draws: int = 0
    losses: int = 0

    @property
    def games(self) -> int:
        return self.wins + self.draws + self.losses

    @property
    def score(self) -> float:
        return self.wins + self.draws / 2

    def counted(self, points: float) -> "Record":
        """This record with one more Game, in which the Agent scored ``points``."""
        if points == 1:
            return replace(self, wins=self.wins + 1)
        if points == 0:
            return replace(self, losses=self.losses + 1)
        return replace(self, draws=self.draws + 1)


@dataclass(frozen=True, kw_only=True)
class LeaderboardRow:
    """One Agent's line on the leaderboard. ``None`` marks a rate with nothing to divide by."""

    agent: ExperimentAgent
    record: Record
    forfeits: int
    rating: Rating
    accuracy: float | None
    average_centipawn_loss: float | None
    blunders_per_100_moves: float | None
    illegal_move_attempts_per_100_turns: float | None
    malformed_tool_calls_per_100_turns: float | None
    tool_calls_per_turn: float | None
    cost_per_move_usd: Decimal | None
    latency_per_turn_ms: float | None
    move_classes: Mapping[MoveClass, int]


@dataclass(frozen=True)
class HeadToHead:
    """One cell of the head-to-head matrix: an Agent's record against one opponent."""

    agent_id: UUID
    opponent_id: UUID
    record: Record


@dataclass(frozen=True)
class ExperimentResults:
    """The leaderboard, best Rating first, and the head-to-head cells of every pairing played.

    ``games_awaiting_evaluation`` counts the finished Games whose move quality is not in yet.
    """

    leaderboard: tuple[LeaderboardRow, ...]
    head_to_head: tuple[HeadToHead, ...]
    games_awaiting_evaluation: int


def experiment_results(repository: ResultsRepository, experiment_id: UUID) -> ExperimentResults:
    """The Experiment's results from its finished Games. Raises ``NoSuchExperiment``."""
    inputs = repository.results_inputs(experiment_id)
    if inputs is None:
        raise NoSuchExperiment(experiment_id)
    scored = [
        ScoredGame(game.white_agent_id, game.black_agent_id, game.start_fen, game.result)
        for game in inputs.games
    ]
    ratings = rate([agent.id for agent in inputs.agents], scored)
    pairings = _pairing_records(scored)
    forfeiters = [
        _loser(game)
        for game, finished in zip(scored, inputs.games, strict=True)
        if finished.forfeit_reason is not None
    ]
    rows = [
        _row(
            agent,
            record=_overall(agent.id, pairings),
            forfeits=forfeiters.count(agent.id),
            rating=ratings[agent.id],
            quality=inputs.move_quality.get(agent.id, _NO_MOVES),
            play=inputs.play.get(agent.id, NO_PLAY),
        )
        for agent in inputs.agents
    ]
    rows.sort(key=lambda row: row.rating.rating, reverse=True)
    cells = tuple(
        HeadToHead(agent_id, opponent_id, record)
        for (agent_id, opponent_id), record in pairings.items()
    )
    return ExperimentResults(
        leaderboard=tuple(rows),
        head_to_head=cells,
        games_awaiting_evaluation=inputs.games_awaiting_evaluation,
    )


def _pairing_records(games: list[ScoredGame]) -> dict[tuple[UUID, UUID], Record]:
    """Each Agent's record against each opponent it has met, from both sides."""
    records: dict[tuple[UUID, UUID], Record] = {}
    for game in games:
        for agent, opponent, points in (
            (game.white, game.black, game.white_score),
            (game.black, game.white, 1 - game.white_score),
        ):
            records[agent, opponent] = records.get((agent, opponent), Record()).counted(points)
    return records


def _overall(agent_id: UUID, pairings: Mapping[tuple[UUID, UUID], Record]) -> Record:
    mine = [record for (agent, _), record in pairings.items() if agent == agent_id]
    return Record(
        wins=sum(r.wins for r in mine),
        draws=sum(r.draws for r in mine),
        losses=sum(r.losses for r in mine),
    )


def _loser(game: ScoredGame) -> UUID:
    """The side that lost a Game decided by a Forfeit: the side that forfeited (ADR-0010)."""
    return game.white if game.white_score == 0 else game.black


def _row(
    agent: ExperimentAgent,
    *,
    record: Record,
    forfeits: int,
    rating: Rating,
    quality: MoveQualityTotals,
    play: AgentPlay,
) -> LeaderboardRow:
    return LeaderboardRow(
        agent=agent,
        record=record,
        forfeits=forfeits,
        rating=rating,
        accuracy=quality.accuracy,
        average_centipawn_loss=quality.average_centipawn_loss,
        blunders_per_100_moves=_rate(
            quality.class_counts[MoveClass.BLUNDER], quality.moves, _PER_100
        ),
        illegal_move_attempts_per_100_turns=_rate(play.illegal_move_attempts, play.turns, _PER_100),
        malformed_tool_calls_per_100_turns=_rate(play.malformed_tool_calls, play.turns, _PER_100),
        tool_calls_per_turn=_rate(play.tool_calls, play.turns),
        cost_per_move_usd=(
            None if play.cost_usd is None or not play.moves else play.cost_usd / play.moves
        ),
        latency_per_turn_ms=_rate(play.latency_ms, play.turns),
        move_classes=quality.class_counts,
    )


def _rate(count: int, base: int, per: int = 1) -> float | None:
    """``count`` per ``per`` of ``base``; ``None`` when ``base`` is 0."""
    return per * count / base if base else None
