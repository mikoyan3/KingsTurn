"""Plays one claimed Game between two Agents, Turn by Turn, storing each Turn as it ends.

The runner keeps only the play loop. Every write to the Game goes through the Game lifecycle
(``game_lifecycle.py``, #104), which also applies the rule that a Game never stays ``running`` after
``play_recorded_game`` returns or raises (#54). The one exception is cancellation, when the app is
shutting down (#66). An error while a Turn is played aborts that Turn and the Game, recorded as an
``internal_error`` event (ADR-0016). An error while storing the Game cannot be trusted to be
recorded, so the lifecycle marks the Game aborted as best it can and the runner re-raises.
"""

import logging

import chess

from kingsturn.application.agent_loop import play_turn
from kingsturn.application.game_lifecycle import GameLifecycle
from kingsturn.application.ports.games import ClaimedGame, GameNoLongerRunning
from kingsturn.application.ports.model_client import ModelClient
from kingsturn.application.ports.tools import ToolServer
from kingsturn.domain.chess_rules import game_outcome
from kingsturn.domain.harness import (
    Agent,
    TurnMessageTemplateError,
    TurnSituation,
    render_turn_message,
)
from kingsturn.domain.sides import side_name
from kingsturn.domain.turns import InfrastructureEvent, TurnOutcome, TurnRecord, start_turn

logger = logging.getLogger(__name__)


async def play_recorded_game(
    game: ClaimedGame,
    *,
    model_client: ModelClient,
    tool_server: ToolServer,
    lifecycle: GameLifecycle,
) -> bool:
    """Play a claimed Game to its end. Return ``True`` if it was played to its end, ``False`` if the
    sweep closed it first.

    Every Turn is stored as soon as it ends. A cancellation (the app shutting down) is not an error:
    it propagates and leaves the Game ``running`` for the stale-Game sweep. If the sweep closes the
    Game while it is being played (a new revision started during a rollout, #68), the repository
    refuses the next write; the runner then stops quietly, without closing the Game again.
    """
    board = chess.Board(game.start_fen)
    try:
        await _play(game, board, model_client, tool_server, lifecycle)
    except GameNoLongerRunning:
        logger.warning("Game %s was closed by another worker (swept); stopping", game.game_id)
        return False
    except Exception:
        logger.exception("Game %s failed outside a Turn; marking it aborted", game.game_id)
        lifecycle.abort_after_failure(game.game_id, game, board)
        raise
    return True


async def _play(
    game: ClaimedGame,
    board: chess.Board,
    model_client: ModelClient,
    tool_server: ToolServer,
    lifecycle: GameLifecycle,
) -> None:
    """The play loop: one Turn per side to move, until the rules or a Turn end the Game."""
    game_id = game.game_id
    last_san: str | None = None
    # The Note each side's last Turn left. It is shown in that side's next Turn only (#23).
    notes: dict[chess.Color, str | None] = {chess.WHITE: None, chess.BLACK: None}
    while (outcome := game_outcome(board)) is None:
        situation = TurnSituation(
            fen=board.fen(),
            side_to_move=side_name(board.turn),
            move_number=board.fullmove_number,
            opponent_last_move=last_san,
            note=notes[board.turn],
        )
        turn = await _play_side_to_move(
            game, board, situation, model_client, tool_server, lifecycle
        )
        lifecycle.record_turn(game_id, turn)
        if turn.outcome == TurnOutcome.ABORTED:
            lifecycle.abort(game_id, game, board)  # the aborted Turn is stored with its event
            return
        if turn.outcome == TurnOutcome.FORFEIT:
            lifecycle.finish_by_forfeit(game_id, game, board, turn.forfeit_reason)
            return
        assert turn.move_uci is not None  # noqa: S101 - a Turn with outcome MOVE has a move
        last_san = turn.move_san
        notes[board.turn] = turn.note_written
        board.push_uci(turn.move_uci)
    lifecycle.finish_by_rules(game_id, game, board, outcome)


async def _play_side_to_move(
    game: ClaimedGame,
    board: chess.Board,
    situation: TurnSituation,
    model_client: ModelClient,
    tool_server: ToolServer,
    lifecycle: GameLifecycle,
) -> TurnRecord:
    """The Turn of the side to move on ``board``, its progress saved as it goes (#123).

    A Turn message that cannot be rendered gives an aborted Turn, with no model call.
    """
    agent = game.agent_to_move(board)
    try:
        message = render_turn_message(agent.harness.turn_message_template, situation)
    except TurnMessageTemplateError as error:
        logger.warning("Turn message of %s cannot be rendered: %s", agent.name, error)
        return _unplayable_turn(agent, board, error, situation.note)
    return await play_turn(
        agent,
        board,
        message,
        model_client,
        tool_server,
        on_progress=lambda so_far: lifecycle.record_turn_in_progress(game.game_id, so_far),
        note_received=situation.note,
        seed=game.seed,
    )


def _unplayable_turn(
    agent: Agent, board: chess.Board, error: Exception, note: str | None
) -> TurnRecord:
    """A Turn that never reached the Model: aborted, with an empty Turn message."""
    turn = start_turn(agent, board, note_received=note)
    turn.abort(InfrastructureEvent.internal_error(error))
    return turn
