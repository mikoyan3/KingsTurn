"""Closes Games a dead worker left ``running`` (#68, ADR-0016 amendment).

A Game is ``running`` while a process plays it. If that process is killed, or cancelled at shutdown
(which deliberately leaves the Game as it is, #66), nothing ever finishes the Game. The worker
sweeps at start-up, before it claims anything.

The orphan rule, and its limit: with one worker, every Game ``running`` when that worker starts is
orphaned, because the only process that could have been playing it is the one that just started.
``queued`` Games have no claim yet and are left to be played. With several workers or API replicas
(#35), "running at start-up" proves nothing (a live worker may own the Game), so the rule needs an
owner id or a heartbeat before the sweep may run in more than one process.

What the sweep does with an orphaned Game is decided by how its last stored Turn ended (#100):
a Forfeit (stored before the Game was closed, ADR-0010) finishes the Game as a loss for the
forfeiting side; an aborted Turn gets the ``orphaned`` event and the Game is aborted; anything else
gets an interrupted Turn and the Game is aborted.
"""

import logging
from uuid import UUID

import chess

from kingsturn.application.game_runner import Clock, GameSetup, game_record_pgn
from kingsturn.application.ports.games import GameNoLongerRunning, GameRepository, RunningGame
from kingsturn.domain.chess_rules import forfeit_outcome
from kingsturn.domain.turns import (
    InfrastructureEvent,
    InfrastructureEventKind,
    TurnOutcome,
    TurnRecord,
)

logger = logging.getLogger(__name__)

ORPHANED_MESSAGE = (
    "The Game was still running when the Game worker started: the process that was playing it "
    "died or was stopped. The Turn under way was lost; the Game is aborted without a result."
)


def sweep_orphaned_games(games: GameRepository, now: Clock) -> list[UUID]:
    """Close every Game stored as ``running``; return the ids of those closed by this call.

    Each Game is closed in one transaction, so a failure leaves it ``running`` for the next sweep,
    and a Game already closed (by another sweep) is skipped. A failure on one Game is logged and
    does not stop the others.
    """
    swept: list[UUID] = []
    for game in games.running_games():
        try:
            closed_as = _close(games, game, now)
        except Exception:
            logger.exception("Could not sweep Game %s; it stays running", game.game_id)
            continue
        if closed_as is not None:
            logger.warning("Swept orphaned Game %s: %s", game.game_id, closed_as)
            swept.append(game.game_id)
    return swept


def _close(games: GameRepository, game: RunningGame, now: Clock) -> str | None:
    """Close one orphaned Game from what was stored; return its new status, or ``None`` if it was
    already closed by someone else."""
    board = chess.Board(game.start_fen)
    for move in game.moves_uci:
        board.push_uci(move)
    setup = GameSetup(
        experiment_id=game.experiment_id,
        white=game.white,
        black=game.black,
        start_fen=game.start_fen,
    )
    if game.last_outcome == TurnOutcome.FORFEIT:
        # The rules already decided the Game (ADR-0010): the forfeiting side's Turn is the
        # side to move in the position after the moves, exactly as the Game runner finishes it.
        outcome = forfeit_outcome(board.turn)
        try:
            games.finish_game(
                game.game_id,
                outcome,
                forfeit_reason=game.last_forfeit_reason,
                pgn=game_record_pgn(setup, board, outcome.result, outcome.termination),
                finished_at=now(),
            )
        except GameNoLongerRunning:
            return None
        return "finished"

    event = InfrastructureEvent(
        kind=InfrastructureEventKind.ORPHANED, message=ORPHANED_MESSAGE, possibly_billed=True
    )
    interrupted_turn: TurnRecord | None = None
    # A last Turn that is not aborted (a move, or none yet) means the Turn under way was lost; an
    # aborted last Turn already is that Turn and only needs the event (ADR-0016).
    if game.last_outcome != TurnOutcome.ABORTED:
        agent = game.white if board.turn == chess.WHITE else game.black
        interrupted_turn = TurnRecord(
            ply=board.ply() + 1,
            color="white" if board.turn == chess.WHITE else "black",
            agent_id=agent.id,
            fen_before=board.fen(),
            turn_message="",
            outcome=TurnOutcome.ABORTED,
            infrastructure_events=[event],
        )
    aborted = games.abort_orphaned_game(
        game.game_id,
        interrupted_turn=interrupted_turn,
        event=event,
        pgn=game_record_pgn(setup, board, "*"),
        finished_at=now(),
    )
    return "aborted" if aborted else None
