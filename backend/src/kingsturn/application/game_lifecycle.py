"""The Game lifecycle: the one module that moves a Game between its statuses (#104).

A Game goes ``queued`` -> ``running`` -> ``finished`` or ``aborted`` (CONTEXT.md; ADR-0016, 0019).
This module is the only caller of the Game repository's writes. It owns:

- claiming the next queued Game (the only way a Game starts, ADR-0019);
- storing each Turn of a running Game, and the Turn in progress as it goes (#123);
- closing a Game for a reason: by the rules, by a Forfeit, by an infrastructure abort (with the
  Turn or the event that caused it), or as an orphan. It builds the PGN of the closing Game;
- the rule that a Game never stays ``running`` once its play has ended (ADR-0016): a failure while
  playing it aborts it;
- the stale-Game sweep (#68, ADR-0016 amendments): closing the Games a dead process left running.

The Game runner (``game_runner.py``) keeps only the play loop; the Game worker (``game_worker.py``)
keeps scheduling, polling and logging context.

The orphan rule, and its limit: with one worker, every Game ``running`` when that worker starts is
orphaned, because the only process that could have been playing it is the one that just started.
``queued`` Games have no claim yet and are left to be played. With several workers or API replicas
(#35), "running at start-up" proves nothing (a live worker may own the Game), so the rule needs an
owner id or a heartbeat before the sweep may run in more than one process.

What the sweep does with an orphaned Game is decided by how its last stored Turn ended (#100):
a Forfeit (stored before the Game was closed, ADR-0010) finishes the Game as a loss for the
forfeiting side; a Move after which the rules have ended the Game finishes it by the rules, exactly
as the runner would have (#119); an aborted Turn gets the ``orphaned`` event and the Game is
aborted; anything else gets an interrupted Turn and the Game is aborted. The interrupted Turn is the
Turn in progress as last saved, with every model call, tool call and event it had made (#131), or
an empty Turn when none was saved. It is aborted even if it had already accepted a move or reached
a Forfeit: a Turn that was never stored never counts as played.
"""

import logging
from collections.abc import Callable
from datetime import datetime
from uuid import UUID

import chess

from kingsturn.application.ports.games import (
    ClaimedGame,
    GameNoLongerRunning,
    GameRepository,
    RunningGame,
)
from kingsturn.domain.chess_rules import (
    GameOutcome,
    GameResult,
    forfeit_outcome,
    game_outcome,
    game_pgn,
    replay,
)
from kingsturn.domain.games import (
    AbortedEnding,
    DecidedEnding,
    GameEnding,
    GameSeats,
    GameStatus,
)
from kingsturn.domain.turns import (
    ForfeitReason,
    InfrastructureEvent,
    InfrastructureEventKind,
    TurnOutcome,
    TurnRecord,
    start_turn,
)

logger = logging.getLogger(__name__)

Clock = Callable[[], datetime]

ORPHANED_MESSAGE = (
    "The Game was still running when the Game worker started: the process that was playing it "
    "died or was stopped. The Turn under way was lost; the Game is aborted without a result."
)


class GameLifecycle:
    """Moves Games between their statuses. Each method is one step the repository makes atomic."""

    def __init__(self, games: GameRepository, now: Clock) -> None:
        self._games = games
        self._now = now

    def claim_next(self) -> ClaimedGame | None:
        """Take the oldest queued Game and mark it running, or ``None`` if none is waiting."""
        return self._games.claim_next_queued(claimed_at=self._now())

    def record_turn(self, game_id: UUID, turn: TurnRecord) -> None:
        """Store a Turn of a running Game as it ends.

        Raises ``GameNoLongerRunning`` if the sweep closed the Game meanwhile (#68).
        """
        self._games.add_turn(game_id, turn)

    def record_turn_in_progress(self, game_id: UUID, turn: TurnRecord) -> None:
        """Save the Turn being played as it stands, for readers of the running Game (#123).

        Best effort: the view only serves a reader, so a failure to save it is logged and never
        raised into the Turn (it must not abort a Game that is playing well).
        """
        try:
            self._games.save_turn_in_progress(game_id, turn)
        except Exception:
            logger.warning("Could not save the Turn in progress of Game %s", game_id, exc_info=True)

    def finish_by_rules(
        self, game_id: UUID, seats: GameSeats, board: chess.Board, outcome: GameOutcome
    ) -> None:
        """Finish a Game the rules decided: ``outcome`` is the result of ``board``."""
        self._close(game_id, seats, board, DecidedEnding(outcome))

    def finish_by_forfeit(
        self,
        game_id: UUID,
        seats: GameSeats,
        board: chess.Board,
        reason: ForfeitReason | None,
    ) -> None:
        """Finish a Game decided by a Forfeit: the side to move on ``board`` loses (ADR-0010)."""
        self._close(game_id, seats, board, DecidedEnding(forfeit_outcome(board.turn), reason))

    def abort(
        self,
        game_id: UUID,
        seats: GameSeats,
        board: chess.Board,
        ending: AbortedEnding | None = None,
    ) -> None:
        """Abort a Game without a result, storing the Turn or event that ``ending`` carries."""
        self._close(game_id, seats, board, ending or AbortedEnding())

    def abort_after_failure(self, game_id: UUID, seats: GameSeats, board: chess.Board) -> None:
        """Abort a Game whose play raised, on a best-effort basis (#54, ADR-0016).

        An error while storing cannot be trusted to be recorded, so a failure here is only logged.
        """
        try:
            self.abort(game_id, seats, board)
        except Exception:
            logger.exception("Could not mark Game %s aborted", game_id)

    def sweep_orphaned(self) -> list[UUID]:
        """Close every Game stored as ``running``; return the ids of those closed by this call.

        Each Game is closed in one transaction, so a failure leaves it ``running`` for the next
        sweep, and a Game already closed (by another sweep) is skipped. A failure on one Game is
        logged and does not stop the others.
        """
        swept: list[UUID] = []
        for game in self._games.running_games():
            try:
                closed = self._close_orphaned(game)
            except Exception:
                logger.exception("Could not sweep Game %s; it stays running", game.game_id)
                continue
            if closed is None:
                continue
            status, how = closed
            if status == GameStatus.FINISHED:
                logger.info("Finished Game %s from its stored Turns: %s", game.game_id, how)
            else:
                logger.warning("Swept orphaned Game %s: aborted, %s", game.game_id, how)
            swept.append(game.game_id)
        return swept

    def _close_orphaned(self, game: RunningGame) -> tuple[GameStatus, str] | None:
        """Close one orphaned Game from what was stored.

        Returns its new status and how it was closed, for the log line, or ``None`` if it was
        already closed by someone else.
        """
        board = replay(game.start_fen, game.moves_uci)
        try:
            if game.last_outcome == TurnOutcome.FORFEIT:
                # The rules already decided the Game (ADR-0010).
                self.finish_by_forfeit(game.game_id, game, board, game.last_forfeit_reason)
                reason = game.last_forfeit_reason
                return GameStatus.FINISHED, "the Forfeit" + (f" ({reason})" if reason else "")
            if game.last_outcome == TurnOutcome.MOVE:
                # A Move that ended the Game by the rules: the runner would have finished it right
                # after storing that Move (#119), so the sweep does the same with the same outcome.
                outcome = game_outcome(board)
                if outcome is not None:
                    self.finish_by_rules(game.game_id, game, board, outcome)
                    return GameStatus.FINISHED, f"the rules ({outcome.termination})"
            event = InfrastructureEvent(
                kind=InfrastructureEventKind.ORPHANED,
                message=ORPHANED_MESSAGE,
                possibly_billed=True,
            )
            # A last Turn that is not aborted (a move, or none yet) means the Turn under way was
            # lost; an aborted last Turn already is that Turn and only needs the event (ADR-0016).
            if game.last_outcome == TurnOutcome.ABORTED:
                ending = AbortedEnding(event=event)
                how = "its last Turn was already aborted"
            else:
                interrupted_turn = _turn_under_way(game, board)
                interrupted_turn.abort(event)
                ending = AbortedEnding(turn=interrupted_turn)
                how = "the Turn under way was lost"
            self.abort(game.game_id, game, board, ending)
        except GameNoLongerRunning:
            return None
        return GameStatus.ABORTED, how

    def _close(
        self, game_id: UUID, seats: GameSeats, board: chess.Board, ending: GameEnding
    ) -> None:
        self._games.close_game(
            game_id,
            ending,
            pgn=game_record_pgn(seats, board, ending),
            finished_at=self._now(),
        )


def _turn_under_way(game: RunningGame, board: chess.Board) -> TurnRecord:
    """The Turn that was under way in an orphaned Game: as last saved (#131), else an empty one."""
    if game.turn_in_progress is not None:
        return game.turn_in_progress
    return start_turn(game.agent_to_move(board), board)


def game_record_pgn(seats: GameSeats, board: chess.Board, ending: GameEnding) -> str:
    """The PGN of a Game closed by ``ending``, from the moves on ``board``.

    An aborted Game has no result (``*``); a decided one names its result and termination.
    """
    result, termination = GameResult.NONE, ""
    if isinstance(ending, DecidedEnding):
        result, termination = ending.outcome.result, ending.outcome.termination
    headers = {
        "Event": "KingsTurn",
        "White": seats.white.name,
        "Black": seats.black.name,
    }
    if termination:
        headers["KingsTurnTermination"] = termination
    return game_pgn(seats.start_fen, (m.uci() for m in board.move_stack), result, headers)
