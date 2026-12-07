"""A Game's status and its seats: who plays whom, from which position.

CONTEXT.md defines Game and Queued Game. The statuses and the seats are what every part of the Game
lifecycle (claim, play, sweep) starts from, so they are defined once, here.
"""

from dataclasses import dataclass
from enum import StrEnum
from uuid import UUID

import chess

from kingsturn.domain.chess_rules import GameOutcome
from kingsturn.domain.harness import Agent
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
    from it. ``start_fen`` is the Opening suite position the Game starts from.
    """

    experiment_id: UUID
    white: Agent
    black: Agent
    start_fen: str = chess.STARTING_FEN

    def agent_to_move(self, board: chess.Board) -> Agent:
        """The Agent whose Turn it is in ``board``."""
        return self.white if board.turn == chess.WHITE else self.black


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


GameEnding = DecidedEnding | AbortedEnding
"""How a Game ends: the reason it is closed and what is stored with it (CONTEXT.md: Game ending)."""
