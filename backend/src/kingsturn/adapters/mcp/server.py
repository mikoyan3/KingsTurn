"""The KingsTurn MCP server, served in-process to the Agent loop (ADR-0012).

One server per Turn, bound to that Turn's ``TurnTools``. The loop talks to it as an MCP client;
the tool list it gets back becomes the native function definitions offered to the Model. Tool
descriptions are part of the Tool set's version (docs/thesis/experiments.md).
"""

from collections.abc import AsyncIterator, Callable, Mapping
from contextlib import asynccontextmanager
from typing import Annotated, Any

from mcp import Client
from mcp.server.mcpserver import MCPServer
from mcp.types import TextContent
from pydantic import Field

from kingsturn.application.ports.model_client import FunctionDefinition
from kingsturn.application.ports.tools import ToolResult
from kingsturn.application.turn_tools import TurnTools

SUBMIT_MOVE_DESCRIPTION = (
    "Submit your chess move in SAN (e.g. Nf3) or UCI (e.g. g1f3). "
    "A legal move ends your turn; an illegal one is explained and you may try again."
)

ToolSet = Callable[[MCPServer, TurnTools], None]
"""Registers the Tools of one Tool set on a server, bound to one Turn's Tools."""


def bare_tool_set(server: MCPServer, tools: TurnTools) -> None:
    @server.tool(name="submit_move", description=SUBMIT_MOVE_DESCRIPTION)
    def submit_move(move: Annotated[str, Field(description="The move in SAN or UCI.")]) -> str:
        return tools.submit_move(move)


STANDARD_TOOL_SETS: Mapping[str, ToolSet] = {"bare": bare_tool_set}


def build_server(tools: TurnTools, tool_set: str, tool_sets: Mapping[str, ToolSet]) -> MCPServer:
    """An MCP server exposing the Tools of ``tool_set``, bound to one Turn."""
    if tool_set not in tool_sets:
        raise ValueError(f"Unknown Tool set: {tool_set}")
    server = MCPServer("kingsturn")
    tool_sets[tool_set](server, tools)
    return server


class McpToolSession:
    """An open MCP client session over one Turn's server."""

    def __init__(self, client: Client, functions: tuple[FunctionDefinition, ...]) -> None:
        self._client = client
        self._functions = functions

    @property
    def functions(self) -> tuple[FunctionDefinition, ...]:
        return self._functions

    async def call(self, name: str, arguments: Mapping[str, Any]) -> ToolResult:
        result = await self._client.call_tool(name, dict(arguments))
        text = "\n".join(part.text for part in result.content if isinstance(part, TextContent))
        return ToolResult(content=text, is_error=bool(result.is_error))


class McpToolServer:
    """``ToolServer`` backed by the in-process KingsTurn MCP server.

    ``tool_sets`` maps each Tool set name to the registration of its Tools; the default is the
    KingsTurn Tool sets, and tests pass their own to serve a Tool set the Game never uses.
    """

    def __init__(self, tool_sets: Mapping[str, ToolSet] = STANDARD_TOOL_SETS) -> None:
        self._tool_sets = tool_sets

    @asynccontextmanager
    async def open(self, tools: TurnTools, tool_set: str) -> AsyncIterator[McpToolSession]:
        async with Client(build_server(tools, tool_set, self._tool_sets)) as client:
            listed = await client.list_tools()
            functions = tuple(
                FunctionDefinition(
                    name=tool.name,
                    description=tool.description or "",
                    parameters=_parameters(tool.input_schema),
                )
                for tool in listed.tools
            )
            yield McpToolSession(client, functions)


def _parameters(schema: Mapping[str, Any]) -> dict[str, Any]:
    """The tool's JSON schema without pydantic's generated titles, which only add tokens."""
    properties = {
        name: {key: value for key, value in spec.items() if key != "title"}
        for name, spec in schema.get("properties", {}).items()
    }
    return {
        "type": "object",
        "properties": properties,
        "required": list(schema.get("required", [])),
    }
