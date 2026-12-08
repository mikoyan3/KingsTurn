"""The KingsTurn MCP server started standalone over stdio, driven by the standard MCP client (#22).

The server is launched as a subprocess the way an external MCP client would launch it, for a
position given as a FEN plus the moves played from it.
"""

import asyncio
import sys

from mcp import Client, StdioServerParameters
from mcp.types import TextContent

AFTER_E4_E5 = StdioServerParameters(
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
"""The server for the ``observe`` Tool set, after 1. e4 e5."""


def test_an_external_mcp_client_lists_the_tool_sets_tools() -> None:
    async def listed_names() -> list[str]:
        async with Client(AFTER_E4_E5) as client:
            listed = await client.list_tools()
            return [tool.name for tool in listed.tools]

    assert asyncio.run(listed_names()) == [
        "submit_move",
        "get_board",
        "get_legal_moves",
        "get_move_history",
        "get_game_state",
    ]


def test_an_external_mcp_client_calls_a_tool_on_the_position_it_was_started_for() -> None:
    async def history() -> list[str]:
        async with Client(AFTER_E4_E5) as client:
            result = await client.call_tool("get_move_history", {})
            return [part.text for part in result.content if isinstance(part, TextContent)]

    assert asyncio.run(history()) == ["1. e4 e5"]
