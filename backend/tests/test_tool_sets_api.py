"""The Tools and the presets through the HTTP API (#143, #220): what the Harness form offers.

``GET /api/tools`` lists every Tool the app's Tool server has, ``GET /api/tool-sets`` the presets
with their Tools, as a Model is offered them. No database is involved.
"""

from typing import Any, Unpack

from mcp.server.mcpserver import MCPServer

from app_client import OtherDependencies, app_client
from kingsturn.adapters.mcp.server import McpToolServer, Report, serve_submit_move
from kingsturn.application.ports.tools import TurnTools
from kingsturn.application.tool_call_outcome import ValidToolCall
from tool_turns import offered_functions

OBSERVE = ["submit_move", "get_board", "get_legal_moves", "get_move_history", "get_game_state"]
CALCULATE = [*OBSERVE, "try_move", "get_square_info"]


def served(path: str, **dependencies: Unpack[OtherDependencies]) -> list[dict[str, Any]]:
    with app_client(**dependencies) as api:
        response = api.get(path)
    assert response.status_code == 200
    body: list[dict[str, Any]] = response.json()
    return body


def test_the_standard_tool_sets_are_listed_in_ladder_order_with_the_tools_a_model_is_offered() -> (
    None
):
    presets = served("/api/tool-sets")

    assert [(entry["name"], [tool["name"] for tool in entry["tools"]]) for entry in presets] == [
        ("bare", ["submit_move"]),
        ("bare+memory", ["submit_move", "write_note"]),
        ("bare+book", ["submit_move", "lookup_opening"]),
        ("bare+memory+book", ["submit_move", "write_note", "lookup_opening"]),
        ("observe", OBSERVE),
        ("observe+memory", [*OBSERVE, "write_note"]),
        ("observe+book", [*OBSERVE, "lookup_opening"]),
        ("observe+memory+book", [*OBSERVE, "write_note", "lookup_opening"]),
        ("calculate", CALCULATE),
        ("calculate+memory", [*CALCULATE, "write_note"]),
        ("calculate+book", [*CALCULATE, "lookup_opening"]),
        ("calculate+memory+book", [*CALCULATE, "write_note", "lookup_opening"]),
    ]
    for entry in presets:
        assert entry["tools"] == [
            {"name": function["name"], "description": function["description"]}
            for function in offered_functions(entry["name"])
        ]


def test_every_tool_is_listed_once_in_the_order_a_model_is_offered_them() -> None:
    tools = served("/api/tools")

    assert [tool["name"] for tool in tools] == [*CALCULATE, "write_note", "lookup_opening"]
    assert [tool["description"] for tool in tools] == [
        function["description"] for function in offered_functions("calculate+memory+book")
    ]


def test_only_submit_move_is_always_offered() -> None:
    tools = served("/api/tools")

    assert [tool["name"] for tool in tools if tool["always_offered"]] == ["submit_move"]


def serve_probe(server: MCPServer, _: TurnTools, report: Report) -> None:
    """A test-only Tool no preset has."""

    @server.tool(name="probe", description="A test-only Tool that is not a move.")
    def probe(text: str) -> str:
        return report(ValidToolCall(f"Probed: {text}"))


def probe_server() -> McpToolServer:
    """A Tool server with ``submit_move`` and a Tool of its own."""
    return McpToolServer({"submit_move": serve_submit_move, "probe": serve_probe})


def test_the_tool_list_follows_the_tool_server() -> None:
    tools = served("/api/tools", tool_server=probe_server())

    assert tools[1] == {
        "name": "probe",
        "description": "A test-only Tool that is not a move.",
        "always_offered": False,
    }
    assert [tool["name"] for tool in tools] == ["submit_move", "probe"]


def test_a_preset_the_tool_server_cannot_serve_is_left_out() -> None:
    presets = served("/api/tool-sets", tool_server=probe_server())

    assert [preset["name"] for preset in presets] == ["bare"]
