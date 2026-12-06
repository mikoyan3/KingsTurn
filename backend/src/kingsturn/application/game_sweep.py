"""Closes Games a dead worker left ``running`` (#68, ADR-0016 amendment).

A Game is ``running`` while a process plays it. If that process is killed, or cancelled at shutdown
(which deliberately leaves the Game as it is, #66), nothing ever finishes the Game. The worker
sweeps at start-up, before it claims anything.

The orphan rule, and its limit: with one worker, every Game ``running`` when that worker starts is
orphaned, because the only process that could have been playing it is the one that just started.
``queued`` Games have no claim yet and are left to be played. With several workers or API replicas
(#35), "running at start-up" proves nothing (a live worker may own the Game), so the rule needs an
owner id or a heartbeat before the sweep may run in more than one process.
"""

import logging
from uuid import UUID

import chess

from kingsturn.application.game_runner import Clock, GameSetup, game_record_pgn
from kingsturn.application.ports.games import GameRepository, RunningGame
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
    """Abort every Game stored as ``running``; return the ids of those aborted by this call.

    Each Game is closed in one transaction, so a failure leaves it ``running`` for the next sweep,
    and a Game already closed (by another sweep) is skipped. A failure on one Game is logged and
    does not stop the others.
    """
    swept: list[UUID] = []
    for game in games.running_games():
        try:
            if _abort(games, game, now):
                logger.warning("Swept orphaned Game %s: aborted", game.game_id)
                swept.append(game.game_id)
        except Exception:
            logger.exception("Could not sweep Game %s; it stays running", game.game_id)
    return swept


def _abort(games: GameRepository, game: RunningGame, now: Clock) -> bool:
    board = chess.Board(game.start_fen)
    for move in game.moves_uci:
        board.push_uci(move)
    setup = GameSetup(
        experiment_id=game.experiment_id,
        white=game.white,
        black=game.black,
        start_fen=game.start_fen,
    )
    event = InfrastructureEvent(
        kind=InfrastructureEventKind.ORPHANED, message=ORPHANED_MESSAGE, possibly_billed=True
    )
    interrupted_turn: TurnRecord | None = None
    # Every stored Turn that ended in a move accounts for one ply; any other stored Turn (an
    # aborted one whose Game was never closed) already is the Turn that was under way.
    if game.stored_turns == len(game.moves_uci):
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
    return games.abort_orphaned_game(
        game.game_id,
        interrupted_turn=interrupted_turn,
        event=event,
        pgn=game_record_pgn(setup, board, "*"),
        finished_at=now(),
    )
