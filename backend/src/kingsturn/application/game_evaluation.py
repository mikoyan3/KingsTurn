"""Evaluating a finished Game with the Referee (#125, research design §11).

``GameEvaluator.evaluate`` searches every position of a finished Game once, judges each Move with
the move quality metrics (``domain/move_quality.py``) and stores the result as a new Evaluation
set. A Game can be evaluated again with other Referee settings without replaying it; an earlier set
is never changed.

Positions where the Game is over need no search: checkmate is evaluated as mate 0 for the side to
move; a draw by the rules (stalemate, insufficient material, or a draw that can be claimed, which
KingsTurn ends the Game on) as 0 centipawns.
"""

from uuid import UUID, uuid4

import chess
from anyio import to_thread

from kingsturn.application.ports.clock import Clock
from kingsturn.application.ports.evaluations import EvaluationRepository
from kingsturn.application.ports.games import GameRepository
from kingsturn.application.ports.referee import Referee
from kingsturn.domain.chess_rules import game_outcome
from kingsturn.domain.evaluations import EvaluatedMove, GameEvaluation
from kingsturn.domain.games import GameStatus
from kingsturn.domain.move_quality import (
    METRIC_DEFINITIONS_VERSION,
    EngineLine,
    Evaluation,
    judge_move,
)
from kingsturn.domain.referee import REFEREE_SETTINGS_V1, RefereeSettings


class GameNotEvaluable(Exception):  # noqa: N818 - domain wording
    """The Game does not exist or is not finished, so it has no Moves to judge yet."""


class GameEvaluator:
    """Evaluates finished Games and stores each Evaluation set."""

    def __init__(
        self,
        games: GameRepository,
        evaluations: EvaluationRepository,
        referee: Referee,
        now: Clock,
    ) -> None:
        self._games = games
        self._evaluations = evaluations
        self._referee = referee
        self._now = now

    async def evaluate(
        self, game_id: UUID, settings: RefereeSettings = REFEREE_SETTINGS_V1
    ) -> GameEvaluation:
        """Evaluate a finished Game with ``settings``, store it and return it.

        Raises ``GameNotEvaluable`` for an unknown Game or one that is not finished.

        The repositories are synchronous, so they are called in a worker thread: the event loop,
        shared by the Game worker and the API, is never blocked by the database (#148).
        """
        game = await to_thread.run_sync(self._games.read_game, game_id)
        if game is None or game.status != GameStatus.FINISHED:
            raise GameNotEvaluable(game_id)
        board = chess.Board(game.start_fen)
        played = [(turn.ply, turn.color, turn.move_uci) for turn in game.turns if turn.move_uci]
        lines = await self._lines(board.copy(), [move for _, _, move in played], settings)
        moves = []
        for index, (ply, color, move_uci) in enumerate(played):
            before, after = lines[index], lines[index + 1]
            evaluation_after = after[0].evaluation
            moves.append(
                EvaluatedMove(
                    ply=ply,
                    color=color,
                    move_uci=move_uci,
                    best_move_uci=before[0].move_uci,
                    best_evaluation=before[0].evaluation,
                    second_move_uci=before[1].move_uci if len(before) > 1 else None,
                    second_evaluation=before[1].evaluation if len(before) > 1 else None,
                    evaluation_after=evaluation_after,
                    judgement=judge_move(lines=before, played_uci=move_uci, after=evaluation_after),
                )
            )
        evaluation = GameEvaluation(
            id=uuid4(),
            game_id=game_id,
            engine=self._referee.engine,
            settings=settings,
            metric_definitions_version=METRIC_DEFINITIONS_VERSION,
            evaluated_at=self._now(),
            moves=tuple(moves),
        )
        await to_thread.run_sync(self._evaluations.add_evaluation, game_id, evaluation)
        return evaluation

    async def _lines(
        self, board: chess.Board, moves: list[str], settings: RefereeSettings
    ) -> list[tuple[EngineLine, ...]]:
        """The Referee's lines for the start position and the position after each Move."""
        lines = [await self._search(board, settings)]
        for move in moves:
            board.push_uci(move)
            lines.append(await self._search(board, settings))
        return lines

    async def _search(
        self, board: chess.Board, settings: RefereeSettings
    ) -> tuple[EngineLine, ...]:
        # The rule that ends the Game, so a draw that can be claimed is a draw here too
        # (experiments.md, "Chess rules") and the Referee never searches a finished position.
        outcome = game_outcome(board)
        if outcome is not None:
            evaluation = (
                Evaluation(mate=0) if outcome.winner is not None else Evaluation(centipawns=0)
            )
            return (_game_over_line(evaluation),)
        return await self._referee.analyse(board.copy(), settings)


def _game_over_line(evaluation: Evaluation) -> EngineLine:
    """The line of a position where the Game is over: no move, only its Evaluation."""
    return EngineLine("", evaluation)
