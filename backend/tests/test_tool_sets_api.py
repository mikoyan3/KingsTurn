"""The Tool sets through the HTTP API (#143): what the Harness version form offers.

``GET /api/tool-sets`` lists every Tool set the app's Tool server serves, each with its Tools as a
Model is offered them. No database is involved.
"""

from typing import Any

from mcp.server.mcpserver import MCPServer

from app_client import app_client
from kingsturn.adapters.mcp.server import McpToolServer, Report, bare_tool_set
from kingsturn.application.ports.tools import TurnTools
from kingsturn.application.tool_call_outcome import ValidToolCall
from tool_turns import offered_functions

OBSERVE = ["submit_move", "get_board", "get_legal_moves", "get_move_history", "get_game_state"]
CALCULATE = [*OBSERVE, "try_move", "get_square_info"]


def tool_sets(**dependencies: Any) -> list[dict[str, Any]]:
    with app_client(**dependencies) as api:
        response = api.get("/api/tool-sets")
    assert response.status_code == 200
    body: list[dict[str, Any]] = response.json()
    return body


def test_the_standard_tool_sets_are_listed_in_ladder_order_with_the_tools_a_model_is_offered() -> (
    None
):
    served = tool_sets()

    assert [(entry["name"], [tool["name"] for tool in entry["tools"]]) for entry in served] == [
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
    for entry in served:
        assert entry["tools"] == [
            {"name": function["name"], "description": function["description"]}
            for function in offered_functions(entry["name"])
        ]


def probe_tool_set(server: MCPServer, tools: TurnTools, report: Report) -> None:
    """A test-only Tool set with one Tool no standard set has."""

    @server.tool(name="probe", description="A test-only Tool that is not a move.")
    def probe(text: str) -> str:
        return report(ValidToolCall(f"Probed: {text}"))


def test_a_tool_server_with_its_own_tool_sets_is_listed_as_it_is() -> None:
    server = McpToolServer(tool_sets={"probing": probe_tool_set, "minimal": bare_tool_set})

    probing, minimal = tool_sets(tool_server=server)

    assert probing == {
        "name": "probing",
        "tools": [{"name": "probe", "description": "A test-only Tool that is not a move."}],
    }
    assert minimal["name"] == "minimal"
    assert [tool["name"] for tool in minimal["tools"]] == ["submit_move"]
