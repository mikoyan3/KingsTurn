"""The "How it works" page's facts, made by KingsTurn's own code (#292;
``docs/thesis/how-it-works-page.md`` §16.1 to §16.3).

The expected values are the tables of that document's §2: what KingsTurn and its Referee produced on
2026-12-17 and 2026-12-18. The generator makes no model call and needs no Stockfish: the Model's
three answers are scripted and the Referee's lines are read from the recording.
"""

import copy
import json
from pathlib import Path
from typing import Any

import pytest

from kingsturn.example_turn.__main__ import write_example_turn
from kingsturn.example_turn.generate import ANSWERS, example_turn
from kingsturn.example_turn.referee_facts import (
    RecordedLine,
    RecordedLinesMismatch,
    read_recorded_lines,
)

pytestmark = pytest.mark.anyio

FEN = "rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5"
FEN_AFTER = "rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P1b1/2N5/PPPP1PPP/R1BQK2R b KQkq - 0 5"
TOOLS = [
    "submit_move",
    "get_board",
    "get_legal_moves",
    "get_move_history",
    "get_game_state",
    "try_move",
    "get_square_info",
]


@pytest.fixture(scope="module")
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture(scope="module")
async def facts() -> dict[str, Any]:
    return await example_turn(read_recorded_lines())


async def test_the_position_is_the_one_before_white_s_fifth_move(facts: dict[str, Any]) -> None:
    position = facts["position"]
    assert position["movesSoFar"] == ["e4", "e5", "Nf3", "d6", "Bc4", "Bg4", "Nc3", "g6"]
    assert position["fen"] == FEN
    assert len(position["fen"]) == 70
    assert (position["ply"], position["moveNumber"]) == (9, 5)
    assert (position["sideToMove"], position["opponentLastMove"]) == ("White", "g6")
    assert position["template"].count("{") == 4
    assert len(position["turnMessage"]) == 147
    assert FEN in position["turnMessage"]


async def test_the_setup_is_the_starting_values_with_the_calculate_tools(
    facts: dict[str, Any],
) -> None:
    setup = facts["setup"]
    assert setup["protocol"] == "text"
    assert [tool["name"] for tool in setup["tools"]] == TOOLS
    assert all(tool["description"] and "type" in tool["parameters"] for tool in setup["tools"])
    assert len(setup["systemMessage"]) == 2469
    assert setup["systemMessage"] == (
        f"{setup['instructions']}\n\n{setup['asking']}\n\n{setup['toolsText']}"
    )
    assert setup["toolsText"].startswith("Available tools:")
    assert setup["stop"] == "</tool_call>"
    assert setup["temperature"] is None
    assert setup["limits"] == {
        "modelCalls": 15,
        "outputTokens": 8000,
        "illegalTries": 3,
        "malformedCalls": 3,
    }
    assert facts["model"]["name"] == "GPT-4.1 mini"
    assert facts["model"]["deployment"] == "gpt-4.1-mini"


async def test_each_model_call_carries_the_conversation_so_far(facts: dict[str, Any]) -> None:
    assert facts["model"]["answers"] == list(ANSWERS)
    calls = facts["calls"]
    assert [len(call["messages"]) for call in calls] == [2, 4, 6]
    assert [m["role"] for m in calls[2]["messages"]] == [
        "system",
        "user",
        "assistant",
        "user",
        "assistant",
        "user",
    ]
    assert calls[0]["messages"][0]["content"] == facts["setup"]["systemMessage"]
    assert calls[0]["messages"][1]["content"] == facts["position"]["turnMessage"]
    assert calls[1]["messages"][2]["content"].startswith("Let me see every legal move first.")


async def test_the_turn_s_three_tool_calls_are_answered_by_kingsturn_s_tools(
    facts: dict[str, Any],
) -> None:
    calls = facts["calls"]
    tool_calls = facts["toolCalls"]
    assert [(c["modelCall"], c["name"], c["arguments"]) for c in tool_calls] == [
        (1, "get_legal_moves", {}),
        (2, "try_move", {"move": "Nxe5"}),
        (3, "submit_move", {"move": "Nxe5"}),
    ]
    assert all(call["valid"] for call in tool_calls)
    assert tool_calls[0]["result"].startswith("Legal moves (35): ")
    assert tool_calls[0]["result"] in calls[2]["messages"][3]["content"]
    assert tool_calls[1]["result"] in calls[2]["messages"][5]["content"]


async def test_the_submitted_move_is_accepted_by_the_rules(facts: dict[str, Any]) -> None:
    assert facts["move"] == {
        "san": "Nxe5",
        "uci": "f3e5",
        "notationMismatch": False,
        "result": "Move accepted: Nxe5.",
        "fenAfter": FEN_AFTER,
    }
    assert facts["tried"] == {"legalReplies": 38, "inCheck": False}


async def test_the_answer_to_a_broken_request_is_kingsturn_s(facts: dict[str, Any]) -> None:
    assert facts["broken"]["answer"] not in ANSWERS
    assert facts["broken"]["result"] == (
        "Malformed tool call: the tool call block is not valid JSON."
    )


async def test_the_answer_to_an_unknown_tool_is_kingsturn_s(facts: dict[str, Any]) -> None:
    assert facts["unknownTool"] == {
        "name": "best_move",
        "result": "Malformed tool call: there is no tool named best_move. "
        f"Available tools: {', '.join(TOOLS)}.",
    }


async def test_a_refused_move_is_answered_by_the_rules(facts: dict[str, Any]) -> None:
    refused = facts["refused"]
    assert refused["move"] == "Kxf7"
    assert refused["result"] == (
        "Illegal move: Kxf7 is not a legal move: it would leave your king in check."
    )
    assert refused["legalMoves"] == ["Ke7"]
    assert refused["kind"] == "leaves_king_in_check"


async def test_the_game_ends_in_mate_on_move_seven(facts: dict[str, Any]) -> None:
    game = facts["game"]
    assert [move["san"] for move in game["moves"]][8:] == ["Nxe5", "Bxd1", "Bxf7+", "Ke7", "Nd5#"]
    assert game["moves"][8] == {"san": "Nxe5", "uci": "f3e5", "side": "White", "fenBefore": FEN}
    assert (game["ending"], game["winner"]) == ("checkmate", "White")


async def test_the_referee_s_judgement_is_recomputed_from_the_recorded_lines(
    facts: dict[str, Any],
) -> None:
    referee = facts["referee"]
    assert referee["engine"] == "Stockfish 15.1"
    assert referee["settings"] == {"nodes": 1_000_000, "hashMb": 64, "threads": 1, "lines": 2}
    assert referee["classLimits"] == {"inaccuracy": 0.10, "mistake": 0.20, "blunder": 0.30}
    moves = referee["moves"]
    assert [move["class"] for move in moves] == [
        *["best", "good", "best", "good", "good", "good", "good", "mistake"],
        *["best", "blunder", "great", "best", "great"],
    ]
    assert [round(move["loss"], 2) for move in moves] == [
        *[0.01, -0.00, -0.02, 0.04, 0.04, 0.07, 0.07, 0.22],
        *[-0.01, 0.69, 0.00, 0.00, 0.00],
    ]
    assert moves[0]["best"] == "e4"
    assert moves[0]["bestEvaluation"] == {"centipawns": 36}
    assert (moves[0]["second"], moves[0]["secondEvaluation"]) == ("d4", {"centipawns": 31})
    assert moves[1]["bestEvaluation"] == {"centipawns": -28}  # from the mover's side
    assert moves[10]["bestEvaluation"] == {"mate": 2}
    assert (moves[11]["second"], moves[11]["secondEvaluation"]) == (None, None)
    assert referee["white"] == {"accuracy": 96.7, "averageCentipawnLoss": 9.7}
    assert referee["black"] == {"accuracy": 76.8, "averageCentipawnLoss": 168.8}


async def test_the_command_writes_the_facts_the_same_way_every_time(
    facts: dict[str, Any], tmp_path: Path
) -> None:
    output = tmp_path / "example-turn.json"
    assert await write_example_turn(output) == 0
    first = output.read_bytes()
    assert json.loads(first) == facts
    assert first.endswith(b"}\n")
    assert b"\r\n" not in first
    await write_example_turn(output)
    assert output.read_bytes() == first


async def test_lines_recorded_for_another_position_are_refused() -> None:
    recorded = copy.deepcopy(read_recorded_lines())
    recorded["positions"][3]["fen"] = FEN
    with pytest.raises(RecordedLinesMismatch, match="position 4"):
        await example_turn(recorded)


@pytest.mark.parametrize(
    ("number", "lines", "reason"),
    [
        (5, [], "no lines"),
        (14, [{"move": "Kd7", "evaluation": {"centipawns": 0}}], "the Game is over"),
        (2, [{"move": "c6", "evaluation": {"cp": -28}}], "evaluation"),
    ],
)
async def test_recorded_lines_that_do_not_fit_their_position_are_refused(
    number: int, lines: list[RecordedLine], reason: str
) -> None:
    recorded = copy.deepcopy(read_recorded_lines())
    recorded["positions"][number - 1]["lines"] = lines
    with pytest.raises(RecordedLinesMismatch, match=f"position {number}.*{reason}"):
        await example_turn(recorded)


async def test_lines_recorded_with_other_settings_are_refused() -> None:
    recorded = copy.deepcopy(read_recorded_lines())
    del recorded["settings"]["hashMb"]
    with pytest.raises(RecordedLinesMismatch, match="settings"):
        await example_turn(recorded)


async def test_a_recorded_move_that_is_not_legal_there_is_refused() -> None:
    recorded = copy.deepcopy(read_recorded_lines())
    recorded["positions"][0]["lines"][0]["move"] = "Nxe5"
    with pytest.raises(RecordedLinesMismatch, match="position 1"):
        await example_turn(recorded)
