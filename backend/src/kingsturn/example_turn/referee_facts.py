"""The Referee's judgement of the "How it works" page's example Game (#292;
``docs/thesis/how-it-works-page.md`` §16).

The Referee's lines were recorded once with Stockfish (``referee_lines.json``), so the facts need no
Engine. The move quality code judges every Move from them.
"""

import json
from collections.abc import Sequence
from pathlib import Path
from typing import TypedDict

import chess

from kingsturn.application.ports.json_value import JsonValue
from kingsturn.domain.chess_rules import game_outcome
from kingsturn.domain.move_quality import (
    LOSS_THRESHOLDS,
    EngineLine,
    Evaluation,
    MoveJudgement,
    judge_move,
    totals,
)
from kingsturn.domain.referee import REFEREE_SETTINGS_V1

RECORDED_LINES = Path(__file__).with_name("referee_lines.json")
"""The Referee's lines for every position of the Game, recorded on 2026-12-17
(``docs/thesis/how-it-works-page.md`` §16.1)."""

_DECIMALS = 4
_ACCURACY_DECIMALS = 2
_TOTAL_DECIMALS = 1

type Facts = dict[str, JsonValue]
"""A part of the page's facts, as written to its JSON file."""


class RecordedEvaluation(TypedDict, total=False):
    """An evaluation as recorded: one of the two keys."""

    centipawns: int
    mate: int


class RecordedLine(TypedDict):
    """One of the Referee's lines: its first move (SAN) and the evaluation of it."""

    move: str
    evaluation: RecordedEvaluation


class RecordedPosition(TypedDict):
    """A position of the Game and the Referee's lines there, best first."""

    fen: str
    lines: list[RecordedLine]


class RecordedLines(TypedDict):
    """The recording file (``referee_lines.json``)."""

    recorded: str
    engine: str
    settings: dict[str, int]
    positions: list[RecordedPosition]


class RecordedLinesMismatch(Exception):
    """The recorded lines do not fit the Game: another position, an illegal move, other settings."""


def read_recorded_lines(path: Path = RECORDED_LINES) -> RecordedLines:
    """The recorded Referee lines, as stored.

    Not validated: the recording is part of this package, and ``referee_facts`` compares its
    settings, positions and moves with the Game.
    """
    recorded: RecordedLines = json.loads(path.read_text(encoding="utf-8"))
    return recorded


def referee_facts(recorded: RecordedLines, game: Sequence[str]) -> Facts:
    """The Referee's lines and judgement of every Move of ``game`` (SAN), and each side's totals.

    Raises ``RecordedLinesMismatch`` when ``recorded`` does not fit the Game.
    """
    settings = recorded["settings"]
    expected = REFEREE_SETTINGS_V1
    if settings != {
        "nodes": expected.nodes,
        "hashMb": expected.hash_mb,
        "threads": expected.threads,
        "lines": expected.multipv,
    }:
        raise RecordedLinesMismatch(f"The lines were recorded with other settings: {settings}")
    lines = _lines_of_game(recorded["positions"], game)
    board = chess.Board()
    moves: list[Facts] = []
    judged: dict[chess.Color, list[MoveJudgement]] = {chess.WHITE: [], chess.BLACK: []}
    for index, san in enumerate(game):
        before, after = lines[index], lines[index + 1]
        move = board.parse_san(san)
        judgement = judge_move(lines=before, played_uci=move.uci(), after=after[0].evaluation)
        judged[board.turn].append(judgement)
        moves.append(_judged_move(board, before, judgement))
        board.push(move)
    return {
        "engine": recorded["engine"],
        "settings": dict(settings),
        "classLimits": {str(move_class): limit for limit, move_class in LOSS_THRESHOLDS},
        "moves": moves,
        "white": _totals(judged[chess.WHITE]),
        "black": _totals(judged[chess.BLACK]),
    }


def _judged_move(
    board: chess.Board, lines: Sequence[EngineLine], judgement: MoveJudgement
) -> Facts:
    """A Move's facts: the Referee's two best ``lines`` in ``board`` and its ``judgement``."""
    best, second = lines[0], lines[1] if len(lines) > 1 else None
    return {
        "best": board.san(chess.Move.from_uci(best.move_uci)),
        "bestEvaluation": _evaluation(best.evaluation),
        "second": None if second is None else board.san(chess.Move.from_uci(second.move_uci)),
        "secondEvaluation": None if second is None else _evaluation(second.evaluation),
        "class": str(judgement.move_class),
        "chancesBefore": round(judgement.winning_chances_before, _DECIMALS),
        "chancesAfter": round(judgement.winning_chances_after, _DECIMALS),
        "loss": round(judgement.loss, _DECIMALS),
        "centipawnLoss": judgement.centipawn_loss,
        "accuracy": round(judgement.accuracy, _ACCURACY_DECIMALS),
    }


def _lines_of_game(
    positions: Sequence[RecordedPosition], game: Sequence[str]
) -> list[tuple[EngineLine, ...]]:
    """The recorded lines of every position the Game reaches, checked against the Game.

    A position where the Game is over was not searched: it is judged as ``GameEvaluator`` judges
    it, checkmate as mate 0 and a draw as 0 centipawns.
    """
    board = chess.Board()
    sans = [*game, None]
    if len(positions) != len(sans):
        raise RecordedLinesMismatch(
            f"The Game reaches {len(sans)} positions, {len(positions)} are recorded"
        )
    lines: list[tuple[EngineLine, ...]] = []
    for number, (position, san) in enumerate(zip(positions, sans, strict=True), start=1):
        if position["fen"] != board.fen():
            raise RecordedLinesMismatch(
                f"Recorded position {number} is {position['fen']}, the Game reaches {board.fen()}"
            )
        outcome = game_outcome(board)
        recorded = position["lines"]
        if outcome is not None:
            if recorded:
                raise RecordedLinesMismatch(
                    f"Recorded position {number} has lines, but the Game is over there"
                )
            over = Evaluation(mate=0) if outcome.winner is not None else Evaluation(centipawns=0)
            lines.append((EngineLine("", over),))
        elif not recorded:
            raise RecordedLinesMismatch(f"Recorded position {number} has no lines")
        else:
            lines.append(tuple(_line(board, line, number) for line in recorded))
        if san is not None:
            board.push_san(san)
    return lines


def _line(board: chess.Board, line: RecordedLine, number: int) -> EngineLine:
    try:
        move = board.parse_san(line["move"])
    except ValueError as error:
        raise RecordedLinesMismatch(
            f"Recorded position {number}: {line['move']} is not a legal move there"
        ) from error
    try:
        evaluation = Evaluation(**line["evaluation"])
    except (TypeError, ValueError) as error:
        raise RecordedLinesMismatch(
            f"Recorded position {number}: {line['evaluation']} is not an evaluation"
        ) from error
    return EngineLine(move.uci(), evaluation)


def _evaluation(evaluation: Evaluation) -> Facts:
    if evaluation.mate is not None:
        return {"mate": evaluation.mate}
    return {"centipawns": evaluation.centipawns}


def _totals(judgements: Sequence[MoveJudgement]) -> Facts:
    total = totals(judgements)
    if total.accuracy is None or total.average_centipawn_loss is None:
        raise RuntimeError("A side of the example Game has no Moves")
    return {
        "accuracy": round(total.accuracy, _TOTAL_DECIMALS),
        "averageCentipawnLoss": round(total.average_centipawn_loss, _TOTAL_DECIMALS),
    }
