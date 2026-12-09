"""A Game as PGN annotated with the Referee's Evaluations and move classes (#34).

Each Move's comment holds its ``[%eval]`` tag (the Evaluation after the Move from White's view, as
Lichess writes it) and its move class, with the Referee's best move when the Move was worse than it.
Chess programs show the classes they know as the usual symbols (``??``, ``?``, ``?!``, ``!!``).
A Game without an Evaluation set is written without comments, a Game not yet over with result ``*``.
"""

from datetime import UTC

import chess
import chess.pgn

from kingsturn.application.game_read_model import GameReadModel
from kingsturn.domain.chess_rules import GameResult, replay
from kingsturn.domain.evaluations import EvaluatedMove, EvaluationSet
from kingsturn.domain.move_quality import Evaluation, MoveClass

_NAGS = {
    MoveClass.BLUNDER: chess.pgn.NAG_BLUNDER,
    MoveClass.MISTAKE: chess.pgn.NAG_MISTAKE,
    MoveClass.INACCURACY: chess.pgn.NAG_DUBIOUS_MOVE,
    MoveClass.GREAT: chess.pgn.NAG_BRILLIANT_MOVE,
}
"""The PGN symbol of each move class that has one, as the Game viewer shows it."""
_BEST_MOVE_PLAYED = (MoveClass.BEST, MoveClass.GREAT)


def annotated_pgn(game: GameReadModel, evaluation: EvaluationSet | None) -> str:
    """The Game's Moves so far as PGN, annotated from ``evaluation`` if it has one."""
    moves = (turn.move_uci for turn in game.turns if turn.move_uci is not None)
    record = chess.pgn.Game.from_board(replay(game.start_fen, moves))
    headers = _headers(game)
    if evaluation is not None:
        # A Game can have several Evaluation sets: say which Engine and search judged this file.
        headers["Annotator"] = f"{evaluation.engine}, {evaluation.settings.nodes} nodes"
    for name, value in headers.items():
        # python-chess writes a double quote unescaped, which would end the header's value early.
        record.headers[name] = value.replace('"', "'")
    if evaluation is not None:
        judged = {move.ply: move for move in evaluation.moves}
        for node in record.mainline():
            _annotate(node, judged[node.ply()])
    return str(record)


def _headers(game: GameReadModel) -> dict[str, str]:
    headers = {
        "Event": "KingsTurn",
        "Date": game.started_at.astimezone(UTC).strftime("%Y.%m.%d"),
        "White": game.white.name,
        "Black": game.black.name,
        "Result": game.result or str(GameResult.NONE),
        "KingsTurnGameId": str(game.id),
        "KingsTurnStatus": str(game.status),
    }
    if game.termination is not None:
        headers["KingsTurnTermination"] = str(game.termination)
    return headers


def _annotate(node: chess.pgn.ChildNode, move: EvaluatedMove) -> None:
    move_class = move.judgement.move_class
    if move_class in _NAGS:
        node.nags.add(_NAGS[move_class])
    sentences = [f"{move_class.capitalize()}."]
    if move_class not in _BEST_MOVE_PLAYED:
        best = node.parent.board().san(chess.Move.from_uci(move.best_move_uci))
        sentences.append(f"Best was {best}.")
    evaluation_tag = _evaluation_tag(move.evaluation_after, side_to_move=node.turn())
    node.comment = " ".join([*evaluation_tag, *sentences])


def _evaluation_tag(evaluation: Evaluation, *, side_to_move: chess.Color) -> list[str]:
    """The ``[%eval]`` tag, or nothing for checkmate, which the tag cannot express."""
    sign = 1 if side_to_move == chess.WHITE else -1
    if evaluation.centipawns is not None:
        return [f"[%eval {sign * evaluation.centipawns / 100:.2f}]"]
    if evaluation.mate:
        return [f"[%eval #{sign * evaluation.mate}]"]
    return []
