"""List the stored Turns in which a Tool told the Agent to play on in a position the Game ends in.

Before #147, ``try_move`` and ``get_game_state`` judged "is the Game over" without claimed draws, so
a ``try_move`` into a threefold repetition or the fifty-move point said "<side> to move", and
``get_game_state`` never said the Game was over. The Game itself ends there (``game_outcome``). This
script replays every stored Game, re-judges each valid ``try_move`` and ``get_game_state`` call with
``game_outcome``, and prints the calls whose stored text did not announce the ending.

Usage (from backend/, so the kingsturn package is importable):

    uv run python ../scripts/find_unannounced_draws.py postgresql+psycopg://user:pass@host:port/db

Read-only: it runs SELECTs only.
"""

import json
import sys
from collections.abc import Iterable
from dataclasses import dataclass

import chess
from sqlalchemy import create_engine, text

from kingsturn.domain.chess_rules import MoveRejected, Termination, game_outcome, read_move

GAMES = text("SELECT id, start_fen FROM games ORDER BY queue_number")
TURNS = text("SELECT id, ply, move_uci FROM turns WHERE game_id = :game_id ORDER BY ply")
TOOL_CALLS = text(
    "SELECT tool_calls.turn_id, tool_calls.sequence, tool_calls.name, tool_calls.arguments, "
    "tool_calls.result FROM tool_calls JOIN turns ON turns.id = tool_calls.turn_id "
    "WHERE turns.game_id = :game_id AND tool_calls.validity = 'valid' "
    "AND tool_calls.name IN ('try_move', 'get_game_state') "
    "ORDER BY turns.ply, tool_calls.sequence"
)
ANNOUNCED = ("The game is drawn.", "Status: checkmate.")
"""A Tool text that contains one of these told the Agent the Game is over (any Tool set version)."""


@dataclass(frozen=True)
class StoredCall:
    turn_id: str
    sequence: int
    name: str
    arguments: str
    result: str


@dataclass(frozen=True)
class Finding:
    game_id: str
    ply: int
    call: StoredCall
    termination: Termination


def unannounced(
    start_fen: str, moves_by_turn: dict[str, tuple[int, str | None]], calls: Iterable[StoredCall]
) -> tuple[list[tuple[int, StoredCall, Termination]], list[StoredCall]]:
    """The calls whose position the Game ends in, while their text did not say so, and the calls
    that could not be re-judged (their stored move no longer reads), which are not checked.

    ``moves_by_turn`` maps each Turn id to its ply and the Move it played (``None`` for none).
    """
    boards: dict[str, chess.Board] = {}
    board = chess.Board(start_fen)
    for turn_id, (_, move_uci) in sorted(moves_by_turn.items(), key=lambda item: item[1][0]):
        boards[turn_id] = board.copy()
        if move_uci is not None:
            board.push_uci(move_uci)
    found = []
    unchecked = []
    for call in calls:
        position = boards[call.turn_id].copy()
        if call.name == "try_move":
            try:
                position.push(read_move(position, json.loads(call.arguments)["move"]).move)
            except (MoveRejected, KeyError, ValueError, TypeError):
                unchecked.append(call)
                continue
        outcome = game_outcome(position)
        if outcome is not None and not any(sign in call.result for sign in ANNOUNCED):
            found.append((moves_by_turn[call.turn_id][0], call, outcome.termination))
    return found, unchecked


def main(database_url: str) -> int:
    engine = create_engine(database_url)
    findings: list[Finding] = []
    unchecked: list[tuple[str, StoredCall]] = []
    with engine.connect() as connection:
        games = connection.execute(GAMES).all()
        for game_id, start_fen in games:
            turns = connection.execute(TURNS, {"game_id": game_id}).all()
            moves_by_turn = {str(turn_id): (ply, move_uci) for turn_id, ply, move_uci in turns}
            calls = [
                StoredCall(str(row[0]), row[1], row[2], row[3], row[4])
                for row in connection.execute(TOOL_CALLS, {"game_id": game_id}).all()
            ]
            missed, skipped = unannounced(start_fen, moves_by_turn, calls)
            findings += [
                Finding(str(game_id), ply, call, termination) for ply, call, termination in missed
            ]
            unchecked += [(str(game_id), call) for call in skipped]
    # A clean result is claimed only for the calls actually re-judged: the unchecked are listed.
    print(
        f"Games checked: {len(games)}. Tool calls that missed the ending: {len(findings)}. "
        f"Tool calls that could not be re-judged: {len(unchecked)}."
    )
    for finding in findings:
        print(
            f"game {finding.game_id} ply {finding.ply} call {finding.call.sequence} "
            f"{finding.call.name}({finding.call.arguments}): {finding.termination}"
        )
    for game_id, call in unchecked:
        print(f"unchecked: game {game_id} call {call.sequence} {call.name}({call.arguments})")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__, file=sys.stderr)
        sys.exit(2)
    sys.exit(main(sys.argv[1]))
