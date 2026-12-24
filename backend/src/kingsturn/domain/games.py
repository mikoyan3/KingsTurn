"""A Game's status and its seats: who plays whom, from which position.

CONTEXT.md defines Game and Queued Game. The statuses and the seats are what every part of the Game
lifecycle (claim, play, sweep) starts from, so they are defined once, here.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from enum import StrEnum
from itertools import combinations
from uuid import UUID

import chess

from kingsturn.domain.chess_rules import GameOutcome
from kingsturn.domain.harness import Agent
from kingsturn.domain.opening_suite import OpeningSuite
from kingsturn.domain.turns import ForfeitReason, InfrastructureEvent, TurnRecord


class GameStatus(StrEnum):
    """Where a Game is in its life: ``queued`` -> ``running`` -> ``finished`` or ``aborted``.

    The values are the strings already stored and served; they must not change, as there is no
    migration for them.
    """

    QUEUED = "queued"
    RUNNING = "running"
    FINISHED = "finished"
    ABORTED = "aborted"


@dataclass(frozen=True)
class GameSeats:
    """Who plays whom, from which position, in which Experiment: the seats of a Game.

    One value for the whole Game lifecycle: queued, claimed, played and swept Games are all set up
    from it. ``start_fen`` is the Opening suite position the Game starts from. ``seed`` is the
    sampling seed drawn when the Game is queued (#26): sent with every model call of the Game where
    the Provider accepts one, and always stored with the Game. ``None`` for Games queued before
    seeds existed.
    """

    experiment_id: UUID
    white: Agent
    black: Agent
    start_fen: str = chess.STARTING_FEN
    seed: int | None = None

    def agent_to_move(self, board: chess.Board) -> Agent:
        """The Agent whose Turn it is in ``board``."""
        return self.white if board.turn == chess.WHITE else self.black


def schedule_game_pairs(
    experiment_id: UUID, first: Agent, second: Agent, suite: OpeningSuite, *, pairs: int
) -> list[GameSeats]:
    """The seats of ``pairs`` Game pairs between two Agents, in queue order (#26).

    Pair ``i`` starts from the suite's position ``i`` (from the first again once the suite is used
    up). Its first Game has ``first`` as White, its second has ``second``: colours come from the
    pairing, never by hand (research design §8).
    """
    if pairs < 1:
        raise ValueError("A schedule needs at least one Game pair.")
    games: list[GameSeats] = []
    for index in range(pairs):
        fen = suite.positions[index % len(suite.positions)].fen
        games.append(GameSeats(experiment_id, first, second, fen))
        games.append(GameSeats(experiment_id, second, first, fen))
    return games


def schedule_round_robin(
    experiment_id: UUID, agents: Sequence[Agent], suite: OpeningSuite, *, pairs: int
) -> list[GameSeats]:
    """``pairs`` Game pairs for every pairing of two distinct Agents, in the Agents' order (#26).

    Every pairing starts from the same positions, so pairings are compared on equal terms.
    """
    pairings = list(combinations(agents, 2))
    if not pairings:
        raise ValueError("A round-robin needs at least two Agents.")
    return [
        seats
        for first, second in pairings
        for seats in schedule_game_pairs(experiment_id, first, second, suite, pairs=pairs)
    ]


@dataclass(frozen=True)
class ListedSeats:
    """Who plays whom, by Agent id, and from which position: what a Game pair is told by (#217)."""

    white: UUID
    black: UUID
    start_fen: str

    def is_paired_with(self, other: "ListedSeats") -> bool:
        """Whether ``other`` has the same two Agents, swapped, and the same starting position."""
        return self.white != self.black and other == ListedSeats(
            self.black, self.white, self.start_fen
        )


def game_pair_numbers(games: Sequence[ListedSeats]) -> list[int | None]:
    """The number of each Game's pair, from 1, or ``None`` for a Game that stands alone (#217).

    ``games`` are all of one Experiment's, in queue order. A pair is not stored: two neighbours are
    one when they start from the same position with their Agents swapped. They are taken from the
    front, so several pairs from one position stay apart, and queueing more Games renumbers no pair.
    One case is ambiguous: a Game queued alone right before a pair, which itself would pair with
    that pair's first Game, is taken as its partner.
    """
    numbers: list[int | None] = []
    pairs = 0
    while len(numbers) < len(games):
        index = len(numbers)
        if index + 1 < len(games) and games[index].is_paired_with(games[index + 1]):
            pairs += 1
            numbers += [pairs, pairs]
        else:
            numbers.append(None)
    return numbers


@dataclass(frozen=True)
class DecidedEnding:
    """A Game ended with a result: by the rules, or by a Forfeit (ADR-0010).

    ``forfeit_reason`` is set when the Game was decided by a Forfeit.
    """

    outcome: GameOutcome
    forfeit_reason: ForfeitReason | None = None


@dataclass(frozen=True)
class AbortedEnding:
    """A Game ended without a result by an infrastructure failure (ADR-0016).

    ``turn``, when given, is the Turn under way and is stored with the closing. Otherwise ``event``,
    when given, is added to the Game's last stored Turn (a Game whose last Turn was already
    aborted). With neither, the Game is aborted as it stands.
    """

    turn: TurnRecord | None = None
    event: InfrastructureEvent | None = None


type GameEnding = DecidedEnding | AbortedEnding
"""How a Game ends: the reason it is closed and what is stored with it (CONTEXT.md: Game ending)."""
