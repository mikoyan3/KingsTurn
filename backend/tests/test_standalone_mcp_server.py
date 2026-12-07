"""The KingsTurn MCP server started standalone over stdio, driven by the standard MCP client (#22).

The server is launched as a subprocess the way an external MCP client would launch it, for a
position given as a FEN plus the moves played from it.
"""

import asyncio
import sys

from mcp import Client, StdioServerParameters
from mcp.types import TextContent


def test_an_external_mcp_client_lists_the_tool_sets_tools_and_calls_one() -> None:
    server = StdioServerParameters(
        command=sys.executable,
        args=[
            "-m",
            "kingsturn.adapters.mcp",
            "--tool-set",
            "observe",
            "--fen",
            "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
            "--moves",
            "e2e4",
            "e7e5",
        ],
    )

    async def session() -> tuple[list[str], list[str]]:
        async with Client(server) as client:
            listed = await client.list_tools()
            result = await client.call_tool("get_move_history", {})
            texts = [part.text for part in result.content if isinstance(part, TextContent)]
            return [tool.name for tool in listed.tools], texts

    names, texts = asyncio.run(session())

    assert names == [
        "submit_move",
        "get_board",
        "get_legal_moves",
        "get_move_history",
        "get_game_state",
    ]
    assert texts == ["1. e4 e5"]
