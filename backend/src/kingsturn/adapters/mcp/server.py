"""The KingsTurn MCP server, served in-process to the Agent loop (ADR-0012).

One server per Turn, bound to that Turn's Tools. The loop talks to it as an MCP client; the tool
list it gets back becomes the native function definitions offered to the Model. Tool descriptions
are part of the Tool set's version (docs/thesis/experiments.md).

The Tool sets are layers (ADR-0009): ``bare`` is Core, ``observe`` adds the Observe Tools and
``calculate`` adds the Calculate Tools to those. The same server can also run standalone over stdio
(``python -m kingsturn.adapters.mcp``) for an external MCP client.

MCP carries only text, so each served Tool hands its Tool call outcome to ``report``, which keeps
the outcome for the session and returns its text as the MCP result. The session then returns the
outcome itself, so the Agent loop never parses result text.
"""

from collections.abc import AsyncIterator, Callable, Mapping
from contextlib import asynccontextmanager
from typing import Annotated, Any

from mcp import Client
from mcp.server.mcpserver import MCPServer
from mcp.types import TextContent
from pydantic import Field

from kingsturn.adapters.opening_book import lichess_opening_book
from kingsturn.application.ports.json_value import JsonObject
from kingsturn.application.ports.model_client import FunctionDefinition
from kingsturn.application.ports.tools import (
    GET_BOARD,
    GET_GAME_STATE,
    GET_LEGAL_MOVES,
    GET_MOVE_HISTORY,
    GET_SQUARE_INFO,
    LOOKUP_OPENING,
    SUBMIT_MOVE,
    TRY_MOVE,
    WRITE_NOTE,
    ServerRefusal,
    TurnTools,
)
from kingsturn.application.tool_call_outcome import ToolCallOutcome
from kingsturn.domain.opening_book import OpeningBook

SUBMIT_MOVE_DESCRIPTION = (
    "Submit your chess move in SAN (e.g. Nf3) or UCI (e.g. g1f3). "
    "A legal move ends your turn; an illegal one is explained and you may try again."
)

Report = Callable[[ToolCallOutcome], str]
"""Keeps a Tool call outcome for the session and returns the text the Model is told."""

ToolSet = Callable[[MCPServer, TurnTools, Report], None]
"""Registers the Tools of one Tool set on a server, bound to one Turn's Tools."""


def bare_tool_set(server: MCPServer, tools: TurnTools, report: Report) -> None:
    @server.tool(name=SUBMIT_MOVE, description=SUBMIT_MOVE_DESCRIPTION)
    def submit_move(move: Annotated[str, Field(description="The move in SAN or UCI.")]) -> str:
        return report(tools.submit_move(move))


GET_BOARD_DESCRIPTION = "Show the current board as a diagram, White at the bottom."
GET_LEGAL_MOVES_DESCRIPTION = (
    "List the legal moves in SAN. "
    "Give a square (e.g. e2) to list only the moves of the piece on it."
)
SQUARE_FILTER_DESCRIPTION = "Optional square such as e2; leave empty for all legal moves."
GET_MOVE_HISTORY_DESCRIPTION = (
    "List the moves played so far in this game, in SAN with move numbers."
)
GET_GAME_STATE_DESCRIPTION = (
    "Show the side to move, whether it is in check, castling rights, the en passant square, "
    "how often this position has occurred, the halfmove clock and material."
)


def observe_tool_set(server: MCPServer, tools: TurnTools, report: Report) -> None:
    bare_tool_set(server, tools, report)

    @server.tool(name=GET_BOARD, description=GET_BOARD_DESCRIPTION)
    def get_board() -> str:
        return report(tools.get_board())

    @server.tool(name=GET_LEGAL_MOVES, description=GET_LEGAL_MOVES_DESCRIPTION)
    def get_legal_moves(
        square: Annotated[str, Field(description=SQUARE_FILTER_DESCRIPTION)] = "",
    ) -> str:
        return report(tools.get_legal_moves(square))

    @server.tool(name=GET_MOVE_HISTORY, description=GET_MOVE_HISTORY_DESCRIPTION)
    def get_move_history() -> str:
        return report(tools.get_move_history())

    @server.tool(name=GET_GAME_STATE, description=GET_GAME_STATE_DESCRIPTION)
    def get_game_state() -> str:
        return report(tools.get_game_state())


TRY_MOVE_DESCRIPTION = (
    "Try a move in SAN or UCI without playing it: shows the resulting position as FEN, whether it "
    "gives check or mate, and the opponent's legal replies. Does not end your turn."
)


GET_SQUARE_INFO_DESCRIPTION = (
    "Show which pieces of each side attack a square (e.g. e4): the attackers and defenders of the "
    "piece on it, or who controls it if empty. Pinned pieces and en passant captures are marked."
)


def calculate_tool_set(server: MCPServer, tools: TurnTools, report: Report) -> None:
    observe_tool_set(server, tools, report)

    @server.tool(name=TRY_MOVE, description=TRY_MOVE_DESCRIPTION)
    def try_move(move: Annotated[str, Field(description="The move in SAN or UCI.")]) -> str:
        return report(tools.try_move(move))

    @server.tool(name=GET_SQUARE_INFO, description=GET_SQUARE_INFO_DESCRIPTION)
    def get_square_info(
        square: Annotated[str, Field(description="The square, e.g. e4.")],
    ) -> str:
        return report(tools.get_square_info(square))


WRITE_NOTE_DESCRIPTION = (
    "Leave a note of at most 500 characters for your next turn: it is shown in your next turn "
    "message, and only there. A later note in the same turn replaces it. Longer text is cut to its "
    "first 500 characters."
)


def memory_layer(server: MCPServer, tools: TurnTools, report: Report) -> None:
    @server.tool(name=WRITE_NOTE, description=WRITE_NOTE_DESCRIPTION)
    def write_note(text: Annotated[str, Field(description="The note.")]) -> str:
        return report(tools.write_note(text))


LOOKUP_OPENING_DESCRIPTION = (
    "Look up the current position in a fixed, published opening book: the name of the opening and "
    "the book moves from here, or that the position is not in the book."
)


def book_layer(book: OpeningBook) -> ToolSet:
    """The ``+book`` layer, looking positions up in ``book`` (loaded at the edge, ADR-0025)."""

    def register(server: MCPServer, tools: TurnTools, report: Report) -> None:
        @server.tool(name=LOOKUP_OPENING, description=LOOKUP_OPENING_DESCRIPTION)
        def lookup_opening() -> str:
            return report(tools.lookup_opening(book))

    return register


def _with_layers(base: ToolSet, *layers: ToolSet) -> ToolSet:
    """``base`` with the optional ``layers`` added after its Tools, in the order given."""

    def register(server: MCPServer, tools: TurnTools, report: Report) -> None:
        base(server, tools, report)
        for layer in layers:
            layer(server, tools, report)

    return register


BASE_TOOL_SETS: Mapping[str, ToolSet] = {
    "bare": bare_tool_set,
    "observe": observe_tool_set,
    "calculate": calculate_tool_set,
}


def optional_layers(book: OpeningBook) -> Mapping[str, tuple[ToolSet, ...]]:
    """The optional layers by Tool set suffix; the ``+book`` layer looks up ``book``."""
    return {
        "": (),
        "+memory": (memory_layer,),
        "+book": (book_layer(book),),
        "+memory+book": (memory_layer, book_layer(book)),
    }


def standard_tool_sets(book: OpeningBook) -> Mapping[str, ToolSet]:
    """Every Tool set: each base set alone, and with the optional layers (ADR-0009)."""
    return {
        f"{name}{suffix}": _with_layers(base, *layers)
        for name, base in BASE_TOOL_SETS.items()
        for suffix, layers in optional_layers(book).items()
    }


TOOL_SET_NAMES = tuple(standard_tool_sets(OpeningBook(())))
"""The standard Tool sets' names, which do not depend on the book (so an empty one serves here)."""


def build_server(
    tools: TurnTools, tool_set: str, tool_sets: Mapping[str, ToolSet], report: Report
) -> MCPServer:
    """An MCP server exposing the Tools of ``tool_set``, bound to one Turn."""
    if tool_set not in tool_sets:
        raise ValueError(f"Unknown Tool set: {tool_set}")
    server = MCPServer("kingsturn")
    tool_sets[tool_set](server, tools, report)
    return server


class McpToolSession:
    """An open MCP client session over one Turn's server."""

    def __init__(
        self,
        client: Client,
        functions: tuple[FunctionDefinition, ...],
        outcomes: list[ToolCallOutcome],
    ) -> None:
        self._client = client
        self._functions = functions
        self._outcomes = outcomes

    @property
    def functions(self) -> tuple[FunctionDefinition, ...]:
        return self._functions

    async def call(self, name: str, arguments: JsonObject) -> ToolCallOutcome | ServerRefusal:
        self._outcomes.clear()
        result = await self._client.call_tool(name, dict(arguments))
        if result.is_error:
            text = "\n".join(part.text for part in result.content if isinstance(part, TextContent))
            return ServerRefusal(content=text)
        if len(self._outcomes) != 1:
            raise RuntimeError(f"Tool {name} ran without reporting exactly one outcome")
        return self._outcomes[0]


class McpToolServer:
    """``ToolServer`` backed by the in-process KingsTurn MCP server.

    ``tool_sets`` maps each Tool set name to the registration of its Tools; the default is the
    KingsTurn Tool sets over the vendored Opening book (read here, at the edge, once per process),
    and tests pass their own to serve a Tool set the Game never uses.
    """

    def __init__(self, tool_sets: Mapping[str, ToolSet] | None = None) -> None:
        self._tool_sets = (
            standard_tool_sets(lichess_opening_book()) if tool_sets is None else tool_sets
        )

    @property
    def tool_set_names(self) -> tuple[str, ...]:
        return tuple(self._tool_sets)

    @asynccontextmanager
    async def open(self, tools: TurnTools, tool_set: str) -> AsyncIterator[McpToolSession]:
        outcomes: list[ToolCallOutcome] = []

        def report(outcome: ToolCallOutcome) -> str:
            outcomes.append(outcome)
            return outcome.result

        server = build_server(tools, tool_set, self._tool_sets, report)
        async with Client(server) as client:
            listed = await client.list_tools()
            functions = tuple(
                FunctionDefinition(
                    name=tool.name,
                    description=tool.description or "",
                    parameters=_parameters(tool.input_schema),
                )
                for tool in listed.tools
            )
            yield McpToolSession(client, functions, outcomes)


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
