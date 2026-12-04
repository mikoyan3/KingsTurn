"""Plays one Game between two Agents, Turn by Turn, storing each Turn as it ends.

A Game never stays ``running`` after ``play_game`` returns or raises (#54). An error while a Turn is
played aborts that Turn and the Game, recorded as an ``internal_error`` event (ADR-0016). An
error while storing the Game cannot be trusted to be recorded, so the runner marks the Game aborted
as best it can and re-raises.
"""

import logging
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

import chess

from kingsturn.application.agent_loop import play_turn
from kingsturn.application.ports.games import GameRepository
from kingsturn.application.ports.model_client import ModelClient
from kingsturn.application.ports.tools import ToolServer
from kingsturn.domain.chess_rules import (
    GameOutcome,
    forfeit_outcome,
    game_outcome,
    game_pgn,
)
from kingsturn.domain.harness import Agent, TurnSituation, render_turn_message
from kingsturn.domain.turns import InfrastructureEvent, TurnOutcome, TurnRecord

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class GameSetup:
    """Who plays whom, from which position, in which Experiment."""

    experiment_id: UUID
    white: Agent
    black: Agent
    start_fen: str = chess.STARTING_FEN


Clock = Callable[[], datetime]


async def play_game(
    setup: GameSetup,
    *,
    model_client: ModelClient,
    tool_server: ToolServer,
    games: GameRepository,
    now: Clock,
) -> UUID:
    """Play the Game to its end and return its id. Every Turn is stored as soon as it ends."""
    game_id = games.create_game(
        experiment_id=setup.experiment_id,
        white=setup.white,
        black=setup.black,
        start_fen=setup.start_fen,
        started_at=now(),
    )
    board = chess.Board(setup.start_fen)
    try:
        await _play(game_id, setup, board, model_client, tool_server, games, now)
    except Exception:
        logger.exception("Game %s failed outside a Turn; marking it aborted", game_id)
        try:
            games.abort_game(game_id, pgn=_pgn(setup, board, "*"), finished_at=now())
        except Exception:
            logger.exception("Could not mark Game %s aborted", game_id)
        raise
    return game_id


async def _play(
    game_id: UUID,
    setup: GameSetup,
    board: chess.Board,
    model_client: ModelClient,
    tool_server: ToolServer,
    games: GameRepository,
    now: Clock,
) -> None:
    last_san: str | None = None
    outcome: GameOutcome | None = None
    forfeit_reason: str | None = None
    while (outcome := game_outcome(board)) is None:
        agent = setup.white if board.turn == chess.WHITE else setup.black
        situation = TurnSituation(
            fen=board.fen(),
            side_to_move="White" if board.turn == chess.WHITE else "Black",
            move_number=board.fullmove_number,
            opponent_last_move=last_san,
        )
        try:
            message = render_turn_message(agent.harness.turn_message_template, situation)
        except Exception as error:
            logger.exception("Turn message of %s cannot be rendered", agent.name)
            turn = _unplayable_turn(agent, board, error)
        else:
            turn = await play_turn(agent, board, message, model_client, tool_server)
        games.add_turn(game_id, turn)
        if turn.outcome == TurnOutcome.ABORTED:
            games.abort_game(game_id, pgn=_pgn(setup, board, "*"), finished_at=now())
            return
        if turn.outcome == TurnOutcome.FORFEIT:
            outcome = forfeit_outcome(board.turn)
            forfeit_reason = turn.forfeit_reason
            break
        assert turn.move_uci is not None  # noqa: S101 - a Turn with outcome MOVE has a move
        last_san = turn.move_san
        board.push_uci(turn.move_uci)
    games.finish_game(
        game_id,
        outcome,
        forfeit_reason=forfeit_reason,
        pgn=_pgn(setup, board, outcome.result, outcome.termination),
        finished_at=now(),
    )


def _unplayable_turn(agent: Agent, board: chess.Board, error: Exception) -> TurnRecord:
    """A Turn that never reached the Model: aborted, with an empty Turn message."""
    turn = TurnRecord(
        ply=board.ply() + 1,
        color="white" if board.turn == chess.WHITE else "black",
        agent_id=agent.id,
        fen_before=board.fen(),
        turn_message="",
    )
    turn.abort(InfrastructureEvent.internal_error(error))
    return turn


def _pgn(setup: GameSetup, board: chess.Board, result: str, termination: str = "") -> str:
    headers = {
        "Event": "KingsTurn",
        "White": setup.white.name,
        "Black": setup.black.name,
    }
    if termination:
        headers["KingsTurnTermination"] = termination
    return game_pgn(setup.start_fen, (m.uci() for m in board.move_stack), result, headers)
