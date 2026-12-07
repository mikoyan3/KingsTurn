"""A Game's status and its seats: who plays whom, from which position.

CONTEXT.md defines Game and Queued Game. The statuses and the seats are what every part of the Game
lifecycle (claim, play, sweep) starts from, so they are defined once, here.
"""

from dataclasses import dataclass
from enum import StrEnum
from uuid import UUID

import chess

from kingsturn.domain.harness import Agent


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
