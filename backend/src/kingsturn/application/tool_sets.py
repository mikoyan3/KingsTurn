"""The Tool sets a Harness version can name, each with its Tools (#143).

The Tools are read from the app's Tool server, opened as a Game opens it, so the list is exactly
what a Model is offered.
"""

from dataclasses import dataclass

import chess

from kingsturn.application.ports.model_client import FunctionDefinition
from kingsturn.application.ports.tools import ToolServer
from kingsturn.application.turn_tools import BoardTurnTools


@dataclass(frozen=True)
class OfferedToolSet:
    """A Tool set by name, with its Tools in the order the Model is offered them."""

    name: str
    tools: tuple[FunctionDefinition, ...]


async def list_tool_sets(tool_server: ToolServer) -> tuple[OfferedToolSet, ...]:
    """Every Tool set ``tool_server`` serves, in its order."""
    offered: list[OfferedToolSet] = []
    for name in tool_server.tool_set_names:
        # A session needs a Turn's Tools; none is called, so the position does not matter.
        async with tool_server.open(BoardTurnTools(chess.Board()), name) as session:
            offered.append(OfferedToolSet(name, session.functions))
    return tuple(offered)
