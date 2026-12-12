"""The Tools a Harness version can offer, and the presets: named Tool sets (#143, #220, ADR-0036).

The Tools are read from the app's Tool server, opened as a Game opens it, so the lists are exactly
what a Model is offered.
"""

from dataclasses import dataclass

import chess

from kingsturn.application.ports.model_client import FunctionDefinition
from kingsturn.application.ports.tools import ToolServer
from kingsturn.application.turn_tools import BoardTurnTools
from kingsturn.domain.tools import TOOL_PRESETS


@dataclass(frozen=True)
class OfferedToolSet:
    """A Tool set by name, with its Tools in the order the Model is offered them."""

    name: str
    tools: tuple[FunctionDefinition, ...]


async def list_tools(tool_server: ToolServer) -> tuple[FunctionDefinition, ...]:
    """Every Tool ``tool_server`` has, in the order a Model is offered them."""
    # A session needs a Turn's Tools; none is called, so the position does not matter.
    tools = BoardTurnTools(chess.Board())
    async with tool_server.open(tools, tool_server.tool_names) as session:
        return session.functions


async def list_tool_sets(tool_server: ToolServer) -> tuple[OfferedToolSet, ...]:
    """The presets in ladder order, without those that need a Tool ``tool_server`` lacks."""
    served = {tool.name: tool for tool in await list_tools(tool_server)}
    return tuple(
        OfferedToolSet(name, tuple(served[tool] for tool in tools))
        for name, tools in TOOL_PRESETS.items()
        if served.keys() >= set(tools)
    )
