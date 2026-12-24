"""Playing one Turn with the fake Model, as the Turn and Tool tests do (#162).

``make_agent`` builds the Agent and ``play`` plays one Turn of it through the real in-process MCP
server. ``call_tool`` plays a Turn in which the Model calls one Tool, then submits a legal move.
``offered_functions`` lists the function definitions the Model is offered. ``CALCULATE_V1`` pins
those definitions word for word.
"""

import asyncio
from typing import Any
from uuid import uuid4

import chess

from fakes import FakeModelClient, Reply, submit_move, tool_call
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.application.agent_loop import play_turn
from kingsturn.application.ports.tools import ToolServer
from kingsturn.domain.harness import Agent, HarnessVersion, ToolCallProtocol, TurnBudget
from kingsturn.domain.tools import TOOL_PRESETS
from kingsturn.domain.turns import ToolCallRecord, TurnOutcome, TurnRecord

SYSTEM_PROMPT = "You are a chess player."
TURN_MESSAGE = "Submit your move with the submit_move tool."
REMINDER = "You did not call a tool. Submit your move by calling the submit_move tool."


def make_agent(
    tool_set: str = "bare",
    *,
    protocol: ToolCallProtocol = ToolCallProtocol.NATIVE,
    turn_budget: TurnBudget | None = None,
) -> Agent:
    """An Agent built in the test: a Model and a Harness version with the given Turn budget
    (the standard one when none is given)."""
    harness = HarnessVersion(
        id=uuid4(),
        name="test-harness",
        system_prompt=SYSTEM_PROMPT,
        turn_message_template="{fen}",
        no_tool_call_reminder=REMINDER,
        tool_set=tool_set,
        tools=TOOL_PRESETS[tool_set],
        tool_call_protocol=protocol,
        temperature=1.0,
        reasoning_effort=None,
        turn_budget=turn_budget or TurnBudget(),
    )
    return Agent(id=uuid4(), name="test-agent", model="gpt-4.1-mini", harness=harness)


def play(
    model: FakeModelClient,
    board: chess.Board | None = None,
    agent: Agent | None = None,
    tool_server: ToolServer | None = None,
) -> TurnRecord:
    """Play one Turn of ``agent`` (default: ``make_agent()``) in ``board``'s position."""
    return asyncio.run(
        play_turn(
            agent or make_agent(),
            board or chess.Board(),
            TURN_MESSAGE,
            model,
            tool_server or McpToolServer(),
        )
    )


def call_tool(
    tool_set: str, name: str, arguments: dict[str, Any], board: chess.Board | None = None
) -> ToolCallRecord:
    """Play a Turn in which the Model calls ``name`` once, then submits a legal move."""
    board = board or chess.Board()
    any_legal = board.san(next(iter(board.legal_moves)))
    model = FakeModelClient(
        [
            Reply(tool_calls=(tool_call(name, arguments, "call_tool"),)),
            submit_move(any_legal, "call_move"),
        ]
    )
    turn = asyncio.run(play_turn(make_agent(tool_set), board, "Your move.", model, McpToolServer()))
    assert turn.outcome == TurnOutcome.MOVE
    return turn.tool_calls[0]


def offered_functions(tool_set: str) -> list[dict[str, Any]]:
    model = FakeModelClient([submit_move("e4")])
    asyncio.run(
        play_turn(make_agent(tool_set), chess.Board(), "Your move.", model, McpToolServer())
    )
    return [
        {"name": f.name, "description": f.description, "parameters": dict(f.parameters)}
        for f in model.requests[0].functions
    ]


NO_ARGUMENTS = {"type": "object", "properties": {}, "required": []}
MOVE_ARGUMENT = {
    "type": "object",
    "properties": {"move": {"description": "The move in SAN or UCI.", "type": "string"}},
    "required": ["move"],
}
# The Tool descriptions and schemas are part of the Tool set version (docs/thesis/experiments.md,
# Tool sets `observe` v1 and `calculate` v1). Pinned word for word, so a refactor of the Tools
# cannot change what the Model is offered.
CALCULATE_V1 = [
    {
        "name": "submit_move",
        "description": "Submit your chess move in SAN (e.g. Nf3) or UCI (e.g. g1f3). A legal move "
        "ends your turn; an illegal one is explained and you may try again.",
        "parameters": MOVE_ARGUMENT,
    },
    {
        "name": "get_board",
        "description": "Show the current board as a diagram, White at the bottom.",
        "parameters": NO_ARGUMENTS,
    },
    {
        "name": "get_legal_moves",
        "description": "List the legal moves in SAN. Give a square (e.g. e2) to list only the "
        "moves of the piece on it.",
        "parameters": {
            "type": "object",
            "properties": {
                "square": {
                    "default": "",
                    "description": "Optional square such as e2; leave empty for all legal moves.",
                    "type": "string",
                }
            },
            "required": [],
        },
    },
    {
        "name": "get_move_history",
        "description": "List the moves played so far in this game, in SAN with move numbers.",
        "parameters": NO_ARGUMENTS,
    },
    {
        "name": "get_game_state",
        "description": "Show the side to move, whether it is in check, castling rights, the en "
        "passant square, how often this position has occurred, the halfmove clock and material.",
        "parameters": NO_ARGUMENTS,
    },
    {
        "name": "try_move",
        "description": "Try a move in SAN or UCI without playing it: shows the resulting position "
        "as FEN, whether it gives check or mate, and the opponent's legal replies. Does not end "
        "your turn.",
        "parameters": MOVE_ARGUMENT,
    },
    {
        "name": "get_square_info",
        "description": "Show which pieces of each side attack a square (e.g. e4): the attackers "
        "and defenders of the piece on it, or who controls it if empty. Pinned pieces and en "
        "passant captures are marked.",
        "parameters": {
            "type": "object",
            "properties": {"square": {"description": "The square, e.g. e4.", "type": "string"}},
            "required": ["square"],
        },
    },
]
