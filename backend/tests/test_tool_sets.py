"""The Observe and Calculate Tools, as the Model sees them through the Tool sets (#22, ADR-0009).

Every test plays one Turn with the fake Model through the real in-process MCP server: the Model
calls a Tool, then submits a legal move. The result asserted is the text stored on the tool call,
which is by construction the text the Model was told. Expected texts are worked out by hand from
the position, never recomputed the way the Tools compute them.
"""

import asyncio
from typing import Any
from uuid import uuid4

import chess

from fakes import FakeModelClient, Reply, submit_move, tool_call
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.application.agent_loop import play_turn
from kingsturn.domain.harness import Agent, HarnessVersion, ToolCallProtocol, TurnBudget
from kingsturn.domain.turns import ToolCallRecord, ToolCallValidity, TurnOutcome


def make_agent(tool_set: str) -> Agent:
    harness = HarnessVersion(
        id=uuid4(),
        name="test-harness",
        system_prompt="You are a chess player.",
        turn_message_template="{fen}",
        no_tool_call_reminder="Call a tool.",
        tool_set=tool_set,
        tool_call_protocol=ToolCallProtocol.NATIVE,
        temperature=1.0,
        reasoning_effort=None,
        turn_budget=TurnBudget(),
    )
    return Agent(id=uuid4(), name="test-agent", model="gpt-4.1-mini", harness=harness)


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


def position(fen: str, *sans: str) -> chess.Board:
    board = chess.Board(fen)
    for san in sans:
        board.push_san(san)
    return board


START = chess.STARTING_FEN


# --- Observe -----------------------------------------------------------------------------------


def test_get_board_shows_a_labelled_diagram_with_white_at_the_bottom() -> None:
    call = call_tool("observe", "get_board", {}, position(START, "e4"))

    assert call.validity == ToolCallValidity.VALID
    assert call.result == (
        "  a b c d e f g h\n"
        "8 r n b q k b n r 8\n"
        "7 p p p p p p p p 7\n"
        "6 . . . . . . . . 6\n"
        "5 . . . . . . . . 5\n"
        "4 . . . . P . . . 4\n"
        "3 . . . . . . . . 3\n"
        "2 P P P P . P P P 2\n"
        "1 R N B Q K B N R 1\n"
        "  a b c d e f g h\n"
        "Black to move. Uppercase is White, lowercase is Black, . is empty."
    )


def test_get_legal_moves_lists_every_legal_move_in_san_in_sorted_order() -> None:
    call = call_tool("observe", "get_legal_moves", {})

    assert call.result == (
        "Legal moves (20): Na3, Nc3, Nf3, Nh3, a3, a4, b3, b4, c3, c4, d3, d4, e3, e4, f3, f4, "
        "g3, g4, h3, h4"
    )


def test_get_legal_moves_for_a_square_lists_only_the_moves_of_the_piece_on_it() -> None:
    assert call_tool("observe", "get_legal_moves", {"square": "e2"}).result == (
        "Legal moves from e2 (2): e3, e4"
    )
    assert call_tool("observe", "get_legal_moves", {"square": "e4"}).result == (
        "No legal moves from e4."
    )


def test_get_legal_moves_for_something_that_is_not_a_square_says_so_and_is_valid() -> None:
    call = call_tool("observe", "get_legal_moves", {"square": "e9"})

    assert call.validity == ToolCallValidity.VALID
    assert call.result == "Not a square: e9. Give a square such as e2."


def test_get_move_history_lists_the_moves_played_with_move_numbers() -> None:
    board = position(START, "e4", "e5", "Nf3")

    assert call_tool("observe", "get_move_history", {}, board).result == "1. e4 e5 2. Nf3"
    assert call_tool("observe", "get_move_history", {}).result == "No moves have been played yet."


def test_get_game_state_counts_a_repeated_position_and_reports_castling_rights_and_material() -> (
    None
):
    board = position(START, "Nf3", "Nf6", "Ng1", "Ng8")

    assert call_tool("observe", "get_game_state", {}, board).result == (
        "Side to move: White\n"
        "Move number: 3\n"
        "In check: no\n"
        "Castling rights: White O-O and O-O-O; Black O-O and O-O-O\n"
        "En passant square: none\n"
        "Times this position has occurred: 2\n"
        "Halfmove clock (50-move rule): 4\n"
        "Material (P=1, N=3, B=3, R=5, Q=9): White 39, Black 39"
    )


def test_get_game_state_reports_check_lost_castling_rights_and_a_material_difference() -> None:
    board = position(START, "e4", "e5", "Ke2", "d5", "exd5", "Bg4+")

    assert call_tool("observe", "get_game_state", {}, board).result == (
        "Side to move: White\n"
        "Move number: 4\n"
        "In check: yes\n"
        "Castling rights: White none; Black O-O and O-O-O\n"
        "En passant square: none\n"
        "Times this position has occurred: 1\n"
        "Halfmove clock (50-move rule): 1\n"
        "Material (P=1, N=3, B=3, R=5, Q=9): White 39, Black 38"
    )


def test_get_game_state_names_the_en_passant_square_only_when_the_capture_is_legal() -> None:
    capturable = position(START, "e4", "Nf6", "e5", "d5")
    not_capturable = position(START, "e4", "d5")

    assert (
        "En passant square: d6\n" in call_tool("observe", "get_game_state", {}, capturable).result
    )
    assert "En passant square: none\n" in (
        call_tool("observe", "get_game_state", {}, not_capturable).result
    )


def test_get_game_state_at_the_fifty_move_point_reports_the_draw_the_game_would_end_in() -> None:
    board = chess.Board("4k3/8/8/8/8/8/4R3/4K3 w - - 100 80")

    assert call_tool("observe", "get_game_state", {}, board).result == (
        "Side to move: White\n"
        "Move number: 80\n"
        "In check: no\n"
        "Castling rights: White none; Black none\n"
        "En passant square: none\n"
        "Times this position has occurred: 1\n"
        "Halfmove clock (50-move rule): 100\n"
        "Material (P=1, N=3, B=3, R=5, Q=9): White 5, Black 0\n"
        "Status: the fifty-move rule. The game is drawn."
    )


# --- Tool sets ---------------------------------------------------------------------------------


def test_a_call_to_a_tool_outside_the_agents_tool_set_is_malformed_and_runs_nothing() -> None:
    bare = call_tool("bare", "get_board", {})
    observe = call_tool("observe", "try_move", {"move": "e4"})

    assert bare.validity == ToolCallValidity.MALFORMED
    assert bare.result == (
        "Malformed tool call: there is no tool named get_board. Available tools: submit_move."
    )
    assert observe.validity == ToolCallValidity.MALFORMED
    assert observe.result == (
        "Malformed tool call: there is no tool named try_move. Available tools: submit_move, "
        "get_board, get_legal_moves, get_move_history, get_game_state."
    )


# --- Calculate ---------------------------------------------------------------------------------


def test_try_move_shows_the_resulting_fen_status_and_every_opponent_reply() -> None:
    call = call_tool("calculate", "try_move", {"move": "Nf3"})

    assert call.validity == ToolCallValidity.VALID
    assert call.result == (
        "After Nf3:\n"
        "FEN: rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1\n"
        "Status: Black to move, not in check.\n"
        "Black's legal replies (20): Na6, Nc6, Nf6, Nh6, a5, a6, b5, b6, c5, c6, d5, d6, e5, e6, "
        "f5, f6, g5, g6, h5, h6"
    )


def test_try_move_shows_a_check_with_its_only_reply() -> None:
    board = position(START, "e4", "f5")

    assert call_tool("calculate", "try_move", {"move": "Qh5+"}, board).result == (
        "After Qh5+:\n"
        "FEN: rnbqkbnr/ppppp1pp/8/5p1Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2\n"
        "Status: Black to move, in check.\n"
        "Black's legal replies (1): g6"
    )


def test_try_move_shows_checkmate_and_who_wins() -> None:
    board = position(START, "f3", "e5", "g4")

    assert call_tool("calculate", "try_move", {"move": "d8h4"}, board).result == (
        "After Qh4#:\n"
        "FEN: rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3\n"
        "Status: checkmate. Black wins.\n"
        "White has no legal replies."
    )


def test_try_move_shows_stalemate_as_a_draw() -> None:
    board = chess.Board("7k/8/6K1/8/8/8/8/5Q2 w - - 0 1")

    assert call_tool("calculate", "try_move", {"move": "Qf7"}, board).result == (
        "After Qf7:\n"
        "FEN: 7k/5Q2/6K1/8/8/8/8/8 b - - 1 1\n"
        "Status: stalemate. The game is drawn.\n"
        "Black has no legal replies."
    )


def test_try_move_into_a_threefold_repetition_shows_the_draw_the_game_would_end_in() -> None:
    board = position(START, "Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1")

    assert call_tool("calculate", "try_move", {"move": "Ng8"}, board).result == (
        "After Ng8:\n"
        "FEN: rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 8 5\n"
        "Status: threefold repetition. The game is drawn.\n"
        "White's legal replies (20): Na3, Nc3, Nf3, Nh3, a3, a4, b3, b4, c3, c4, d3, d4, e3, e4, "
        "f3, f4, g3, g4, h3, h4"
    )


def test_try_move_with_an_illegal_move_explains_why_and_is_not_an_illegal_move_attempt() -> None:
    call = call_tool("calculate", "try_move", {"move": "e5"})

    assert call.validity == ToolCallValidity.VALID
    assert call.illegal_move_kind is None
    assert call.result == "Not a legal move: e5 is not a legal move in this position."


def test_get_square_info_lists_attackers_and_defenders_and_marks_a_pinned_defender() -> None:
    board = position(START, "e4", "e5", "Nf3", "Nc6", "Bb5", "d6")

    assert call_tool("calculate", "get_square_info", {"square": "e5"}, board).result == (
        "e5: Black pawn\n"
        "Attacked by White (1): knight f3\n"
        "Defended by Black (2): knight c6 (pinned to its king), pawn d6"
    )


def test_get_square_info_counts_a_pawn_that_can_capture_en_passant_as_an_attacker() -> None:
    board = position(START, "e4", "Nf6", "e5", "d5")

    assert call_tool("calculate", "get_square_info", {"square": "d5"}, board).result == (
        "d5: Black pawn\n"
        "Attacked by White (1): pawn e5 (en passant)\n"
        "Defended by Black (2): knight f6, queen d8"
    )


def test_get_square_info_on_an_empty_square_lists_who_controls_it() -> None:
    assert call_tool("calculate", "get_square_info", {"square": "e3"}).result == (
        "e3: empty\nControlled by White (2): pawn d2, pawn f2\nControlled by Black: none"
    )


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


def test_the_calculate_tool_set_offers_the_function_definitions_pinned_for_version_1() -> None:
    assert offered_functions("calculate") == CALCULATE_V1


def test_the_observe_tool_set_offers_the_core_and_observe_tools_only() -> None:
    assert offered_functions("observe") == CALCULATE_V1[:5]


def test_get_legal_moves_reads_a_square_in_any_case_and_names_it_in_lowercase() -> None:
    assert call_tool("observe", "get_legal_moves", {"square": " E2 "}).result == (
        "Legal moves from e2 (2): e3, e4"
    )
    assert call_tool("observe", "get_legal_moves", {"square": " "}).result.startswith(
        "Legal moves (20): "
    )
