"""Ratings: Bradley-Terry fitted to all of an Experiment's Games at once (research design §12).

CONTEXT.md: Rating. A draw counts as half a win, and a Forfeit as the loss it already is in the
Game's result. The fit is shown on the Elo scale with the Experiment's average Agent at 1500, with
a 95% interval from resampling Game pairs, and is provisional below 10 Games.
"""

import functools
import math
import random
import statistics
from collections.abc import Sequence
from dataclasses import dataclass
from uuid import UUID

from kingsturn.domain.chess_rules import GameResult

ANCHOR = 1500.0
"""The Rating of the Experiment's average Agent."""
PROVISIONAL_BELOW_GAMES = 10
"""An Agent with fewer finished Games than this has a provisional Rating."""
BOOTSTRAP_RESAMPLES = 1000
BOOTSTRAP_SEED = 31
"""Fixed, so a Rating's interval is the same every time it is computed (#31)."""
_INTERVAL_QUANTILES = 40
"""Cut points every 2.5%, so the outermost two bound the 95% interval."""
_ELO_PER_NATURAL_LOG = 400 / math.log(10)
"""Elo points per unit of log-strength: an Elo difference of 400 is 10:1 odds."""
_VIRTUAL_DRAW = 0.5
"""The score of each Agent's one virtual Game with the reference Agent: a draw."""
_CONVERGED = 1e-10
"""The largest change in any log-strength at which the fit has converged."""
_MAX_ITERATIONS = 100
_CACHED_RATINGS = 32
"""How many fits (Agents and Games) are kept: a few Experiments being looked at at once."""
_WHITE_SCORE: dict[str, float] = {
    GameResult.WHITE_WON: 1.0,
    GameResult.DRAW: 0.5,
    GameResult.BLACK_WON: 0.0,
}
"""White's score for each stored result. A Forfeit is stored as the loss it is (ADR-0010)."""

type _Matrix = list[list[float]]


@dataclass(frozen=True)
class ScoredGame:
    """A finished Game as the fit sees it: who played whom, from where, and its result."""

    white: UUID
    black: UUID
    start_fen: str
    result: str

    @property
    def white_score(self) -> float:
        """1 for a White win, 1/2 for a draw, 0 for a Black win."""
        return _WHITE_SCORE[self.result]


@dataclass(frozen=True)
class Rating:
    """An Agent's Rating on the Elo scale, with its 95% bootstrap interval."""

    rating: float
    lower: float
    upper: float
    games: int

    @property
    def is_provisional(self) -> bool:
        """Too few Games to read much into it: shown marked as such."""
        return self.games < PROVISIONAL_BELOW_GAMES


def rate(agents: Sequence[UUID], games: Sequence[ScoredGame]) -> dict[UUID, Rating]:
    """The Rating of each of ``agents`` from ``games`` (finished Games, in queue order).

    The interval comes from refitting ``BOOTSTRAP_RESAMPLES`` resamples of the Game pairs, drawn
    with a fixed seed so the same Games always give the same interval. Being a pure function of
    its inputs, the result is cached: the Results tab asks again while Games are played, and the
    bootstrap is rerun only when a Game has finished since.
    """
    return dict(_rate(tuple(agents), tuple(games)))


@functools.lru_cache(maxsize=_CACHED_RATINGS)
def _rate(agents: tuple[UUID, ...], games: tuple[ScoredGame, ...]) -> dict[UUID, Rating]:
    fitted = _fit(agents, games)
    units = _game_pairs(games)
    resampler = random.Random(BOOTSTRAP_SEED)  # noqa: S311 - resampling Games, not security
    refits = [
        _fit(agents, [g for unit in resampler.choices(units, k=len(units)) for g in unit])
        for _ in range(BOOTSTRAP_RESAMPLES)
    ]
    ratings: dict[UUID, Rating] = {}
    for agent in agents:
        cuts = statistics.quantiles(
            [refit[agent] for refit in refits], n=_INTERVAL_QUANTILES, method="inclusive"
        )
        played = sum(agent in (scored.white, scored.black) for scored in games)
        ratings[agent] = Rating(fitted[agent], lower=cuts[0], upper=cuts[-1], games=played)
    return ratings


def _game_pairs(games: Sequence[ScoredGame]) -> list[tuple[ScoredGame, ...]]:
    """The Games grouped into Game pairs, the units the bootstrap resamples (research design §12).

    A Game pairs with the earliest unpaired Game between the same two Agents from the same
    starting position with the colours swapped. A Game left without a partner (its partner was
    aborted or is not played yet) is a unit of its own.
    """
    units: list[tuple[ScoredGame, ...]] = []
    waiting: dict[tuple[UUID, UUID, str], list[int]] = {}
    for scored in games:
        partner = waiting.get((scored.black, scored.white, scored.start_fen))
        if partner:
            index = partner.pop(0)
            units[index] = (*units[index], scored)
            continue
        waiting.setdefault((scored.white, scored.black, scored.start_fen), []).append(len(units))
        units.append((scored,))
    return units


def _fit(agents: Sequence[UUID], games: Sequence[ScoredGame]) -> dict[UUID, float]:
    """Bradley-Terry fitted by maximum likelihood, as Elo-scale Ratings averaging 1500.

    Every Agent also draws one virtual Game with a fixed reference Agent of log-strength 0: the
    prior that keeps an Agent that lost or won every Game finite (decided 2026-12-09, #31). The
    fit is the exact maximum of that likelihood, found by Newton's method; the Ratings are then
    shifted so their mean is 1500, which moves the reference with them and changes no difference
    between Agents.
    """
    index = {agent: i for i, agent in enumerate(agents)}
    size = len(agents)
    score = [[0.0] * size for _ in agents]
    for scored in games:
        white, black = index[scored.white], index[scored.black]
        score[white][black] += scored.white_score
        score[black][white] += 1 - scored.white_score
    strength = [0.0] * size
    for _ in range(_MAX_ITERATIONS):
        step = _newton_step(strength, score)
        # Converged when the full Newton step is tiny, never because a halved step moved little.
        if max(abs(change) for change in step) < _CONVERGED:
            break
        current = _log_likelihood(strength, score)
        scale = 1.0
        while _log_likelihood(_moved(strength, step, scale), score) < current:
            scale /= 2
        strength = _moved(strength, step, scale)
    mean = sum(strength) / size
    return {
        agent: ANCHOR + _ELO_PER_NATURAL_LOG * (strength[i] - mean) for agent, i in index.items()
    }


def _expected(mine: float, theirs: float) -> float:
    """The expected score of a player of log-strength ``mine`` against one of ``theirs``."""
    return 1 / (1 + math.exp(theirs - mine))


def _log_likelihood(strength: list[float], score: _Matrix) -> float:
    """The log-likelihood of the scores, the virtual draws included."""
    total = 0.0
    for i, mine in enumerate(strength):
        total += _VIRTUAL_DRAW * (math.log(_expected(mine, 0)) + math.log(_expected(0, mine)))
        for j, theirs in enumerate(strength):
            if score[i][j]:
                total += score[i][j] * math.log(_expected(mine, theirs))
    return total


def _newton_step(strength: list[float], score: _Matrix) -> list[float]:
    """The Newton step towards the maximum: the gradient solved against the information."""
    size = len(strength)
    gradient = [0.0] * size
    information = [[0.0] * size for _ in strength]
    for i, mine in enumerate(strength):
        against_reference = _expected(mine, 0)
        gradient[i] = 2 * _VIRTUAL_DRAW * (_VIRTUAL_DRAW - against_reference)
        information[i][i] = 2 * _VIRTUAL_DRAW * against_reference * (1 - against_reference)
        for j, theirs in enumerate(strength):
            meetings = score[i][j] + score[j][i]
            if i == j or not meetings:
                continue
            expected = _expected(mine, theirs)
            gradient[i] += score[i][j] - meetings * expected
            weight = meetings * expected * (1 - expected)
            information[i][i] += weight
            information[i][j] -= weight
    return _solve(information, gradient)


def _moved(strength: list[float], step: list[float], scale: float) -> list[float]:
    return [value + scale * change for value, change in zip(strength, step, strict=True)]


def _solve(matrix: _Matrix, vector: list[float]) -> list[float]:
    """``x`` with ``matrix @ x == vector``, by Gaussian elimination with partial pivoting.

    The information matrix is positive definite (the virtual draws make it so), so it is never
    singular.
    """
    size = len(vector)
    rows = [[*row, value] for row, value in zip(matrix, vector, strict=True)]
    for column in range(size):
        pivot = max(range(column, size), key=lambda row: abs(rows[row][column]))
        rows[column], rows[pivot] = rows[pivot], rows[column]
        for row in range(column + 1, size):
            factor = rows[row][column] / rows[column][column]
            rows[row] = [a - factor * b for a, b in zip(rows[row], rows[column], strict=True)]
    solution = [0.0] * size
    for row in reversed(range(size)):
        known = sum(rows[row][k] * solution[k] for k in range(row + 1, size))
        solution[row] = (rows[row][size] - known) / rows[row][row]
    return solution
