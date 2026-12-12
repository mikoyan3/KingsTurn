"""The KingsTurn MCP server, started standalone over stdio for an external MCP client (#22).

    python -m kingsturn.adapters.mcp --tool-set calculate --fen "<FEN>" --moves e2e4 e7e5

Serves the Tools of one Tool set for one fixed position: the FEN (default: the start position)
with the given UCI moves played from it, so the move history and repetition count are known. The
position never changes; ``submit_move`` only says whether the move would be accepted.
"""

import argparse
from collections.abc import Sequence

import chess

from kingsturn.adapters.mcp.server import build_server, kingsturn_tools
from kingsturn.adapters.opening_book import lichess_opening_book
from kingsturn.application.tool_call_outcome import ToolCallOutcome
from kingsturn.application.turn_tools import BoardTurnTools
from kingsturn.domain.tools import TOOL_PRESETS


def main(argv: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(
        prog="python -m kingsturn.adapters.mcp",
        description="Serve the KingsTurn Tools for one position over stdio.",
    )
    parser.add_argument("--tool-set", choices=sorted(TOOL_PRESETS), default="calculate")
    parser.add_argument("--fen", default=chess.STARTING_FEN, help="The starting position.")
    parser.add_argument("--moves", nargs="*", default=[], help="UCI moves played from the FEN.")
    arguments = parser.parse_args(argv)

    try:
        board = chess.Board(arguments.fen)
    except ValueError as error:
        parser.error(f"--fen: {error}")
    for move in arguments.moves:
        try:
            board.push_uci(move)
        except ValueError:
            parser.error(f"--moves: {move} is not a legal UCI move in {board.fen()}")

    def report(outcome: ToolCallOutcome) -> str:
        return outcome.result

    names = TOOL_PRESETS[arguments.tool_set]
    served = kingsturn_tools(lichess_opening_book())
    server = build_server(BoardTurnTools(board), names, served, report)
    server.run(transport="stdio")


if __name__ == "__main__":
    main()
