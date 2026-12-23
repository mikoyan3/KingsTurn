"""The example Turn and its Game, as the "How it works" page shows them (#292;
``docs/thesis/how-it-works-page.md`` §2 and §16.2).

Only two things are invented (research design §34.1): the moves of the Game and the Model's three
answers (``ANSWERS``). Everything else comes from KingsTurn's code: the Agent loop plays the Turn
with a scripted Model in place of a Provider, the Tools answer, the rules accept or refuse, and the
move quality code judges every Move (``referee_facts.py``). The broken request and the call to the
unknown Tool ``best_move`` are derived from the third answer, so their answers are KingsTurn's own
as well.

The output's keys are the page's (camelCase, §16.2 of the same document); its numbers are rounded so
the file is the same on every machine.
"""

import json
from collections.abc import Sequence
from dataclasses import replace
from uuid import UUID

import chess

from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.application.agent_loop import play_turn
from kingsturn.application.harness_versions import starting_values
from kingsturn.application.ports.model_client import (
    AssistantMessage,
    FinishReason,
    Message,
    ModelRequest,
    ModelResponse,
    SystemMessage,
    TokenUsage,
    ToolResultMessage,
    UserMessage,
)
from kingsturn.application.text_protocol import INSTRUCTIONS, STOP_SEQUENCES
from kingsturn.application.tool_call_outcome import IllegalMoveAttempt
from kingsturn.application.turn_tools import BoardTurnTools
from kingsturn.domain.chess_rules import game_outcome
from kingsturn.domain.harness import (
    Agent,
    HarnessVersion,
    TurnSituation,
    render_turn_message,
)
from kingsturn.domain.lineup import LINEUP
from kingsturn.domain.sides import side_name
from kingsturn.domain.tools import SUBMIT_MOVE, TOOL_PRESETS
from kingsturn.domain.turns import ToolCallRecord, ToolCallValidity, TurnRecord
from kingsturn.example_turn.referee_facts import Facts, RecordedLines, referee_facts

OPENING = ("e4", "e5", "Nf3", "d6", "Bc4", "Bg4", "Nc3", "g6")
"""The moves before the example Turn: White to play move 5."""
GAME = (*OPENING, "Nxe5", "Bxd1", "Bxf7+", "Ke7", "Nd5#")
"""The whole example Game: the Turn's Nxe5, then a quick mate."""
REFUSED = (*OPENING, "Nxe5", "Bxd1", "Bxf7+")
"""The position of the refused move: Black in check after 6. Bxf7+."""
REFUSED_MOVE = "Kxf7"
UNKNOWN_TOOL = "best_move"
"""A Tool a Model might wish for; KingsTurn has none that gives advice (ADR-0009)."""

DEPLOYMENT = "gpt-4.1-mini"
TOOL_SET = "calculate"

ANSWERS = (
    # As a Provider returns them under the ``text`` protocol: generation stopped at the stop
    # sequence, which is not part of the content.
    (
        "Let me see every legal move first.\n"
        '<tool_call>\n{"name": "get_legal_moves", "arguments": {}}\n'
    ),
    (
        "Nxe5 looks strong. Let me check it.\n"
        '<tool_call>\n{"name": "try_move", "arguments": {"move": "Nxe5"}}\n'
    ),
    '<tool_call>\n{"name": "submit_move", "arguments": {"move": "Nxe5"}}\n',
)
"""The Model's three answers: the only scripted texts (research design §34.1)."""
BROKEN_ANSWER = ANSWERS[2].replace("}}", "}")
"""The third answer with a brace missing: a request KingsTurn cannot read."""
UNKNOWN_TOOL_ANSWER = ANSWERS[2].replace(SUBMIT_MOVE, UNKNOWN_TOOL)
"""The third answer asking for a Tool that does not exist."""


class ScriptedModel:
    """A ``ModelClient`` that answers with fixed texts and keeps every request it was sent."""

    def __init__(self, answers: Sequence[str]) -> None:
        self._answers = list(answers)
        self.requests: list[ModelRequest] = []

    async def complete(self, request: ModelRequest) -> ModelResponse:
        self.requests.append(request)
        return ModelResponse(
            content=self._answers.pop(0),
            tool_calls=(),
            finish_reason=FinishReason.STOP,
            usage=TokenUsage(0, 0),
            latency_ms=0,
            raw_request="{}",
            raw_response="{}",
        )


async def example_turn(recorded: RecordedLines) -> Facts:
    """Every fact of the page's example Turn and Game (``how-it-works-page.md`` §16.2).

    Raises ``RecordedLinesMismatch`` when ``recorded`` does not fit the Game.
    """
    harness = replace(starting_values(), tools=TOOL_PRESETS[TOOL_SET], tool_set=TOOL_SET)
    board = _board_after(OPENING)
    turn_message = render_turn_message(harness.turn_message_template, _situation(board))
    model = ScriptedModel(ANSWERS)
    record = await play_turn(_agent(harness), board, turn_message, model, McpToolServer())
    if record.move_uci is None or record.move_san is None:
        raise RuntimeError(f"The example Turn did not end with a move: {record.outcome}")
    after = board.copy()
    after.push_uci(record.move_uci)
    return {
        "position": _position(board, harness, turn_message),
        "setup": await _setup(board, harness, model.requests[0]),
        "model": {
            "name": next(m.display_name for m in LINEUP if m.deployment == DEPLOYMENT),
            "deployment": DEPLOYMENT,
            "answers": list(ANSWERS),
        },
        "calls": [
            {"messages": [_message(message) for message in request.messages]}
            for request in model.requests
        ],
        "toolCalls": [_tool_call(call) for call in record.tool_calls],
        "broken": {
            "answer": BROKEN_ANSWER,
            "result": await _first_answer(harness, board, turn_message, BROKEN_ANSWER),
        },
        "unknownTool": {
            "name": UNKNOWN_TOOL,
            "result": await _first_answer(harness, board, turn_message, UNKNOWN_TOOL_ANSWER),
        },
        "move": _move(record, after),
        "tried": {"legalReplies": after.legal_moves.count(), "inCheck": after.is_check()},
        "refused": _refused(),
        "game": _game(),
        "referee": referee_facts(recorded, GAME),
    }


def _position(board: chess.Board, harness: HarnessVersion, turn_message: str) -> Facts:
    return {
        "movesSoFar": list(OPENING),
        "fen": board.fen(),
        "ply": board.ply() + 1,
        "moveNumber": board.fullmove_number,
        "sideToMove": side_name(board.turn),
        "opponentLastMove": OPENING[-1],
        "template": harness.turn_message_template,
        "turnMessage": turn_message,
    }


async def _setup(board: chess.Board, harness: HarnessVersion, first_call: ModelRequest) -> Facts:
    """What the Turn is played with; ``first_call`` holds the system message as it was sent."""
    system_message = _content(first_call.messages[0])
    async with McpToolServer().open(BoardTurnTools(board), harness.tools) as session:
        functions = session.functions
    return {
        "protocol": str(harness.tool_call_protocol),
        "tools": [
            {"name": f.name, "description": f.description, "parameters": dict(f.parameters)}
            for f in functions
        ],
        "instructions": harness.system_prompt,
        "asking": INSTRUCTIONS,
        "toolsText": system_message[system_message.index("Available tools:") :],
        "systemMessage": system_message,
        "stop": STOP_SEQUENCES[0],
        "temperature": harness.temperature,
        "limits": {
            "modelCalls": harness.turn_budget.max_model_calls,
            "outputTokens": harness.turn_budget.max_output_tokens,
            "illegalTries": harness.turn_budget.max_illegal_move_attempts,
            "malformedCalls": harness.turn_budget.max_malformed_tool_calls,
        },
    }


def _tool_call(call: ToolCallRecord) -> Facts:
    return {
        "modelCall": call.model_call_sequence,
        "name": call.name,
        "arguments": json.loads(call.arguments),
        "result": call.result,
        "valid": call.validity == ToolCallValidity.VALID,
    }


def _move(record: TurnRecord, after: chess.Board) -> Facts:
    """The accepted Move and the position after it."""
    accepted = record.tool_calls[-1]
    return {
        "san": record.move_san,
        "uci": record.move_uci,
        "notationMismatch": bool(accepted.notation_mismatch),
        "result": accepted.result,
        "fenAfter": after.fen(),
    }


def _board_after(sans: Sequence[str]) -> chess.Board:
    board = chess.Board()
    for san in sans:
        board.push_san(san)
    return board


def _situation(board: chess.Board) -> TurnSituation:
    last = board.peek()
    before = board.copy()
    before.pop()
    return TurnSituation(
        fen=board.fen(),
        side_to_move=side_name(board.turn),
        move_number=board.fullmove_number,
        opponent_last_move=before.san(last),
    )


def _agent(harness: HarnessVersion) -> Agent:
    return Agent(id=UUID(int=1), name="example", model=DEPLOYMENT, harness=harness)


def _content(message: Message) -> str:
    match message:
        case SystemMessage(content=content) | UserMessage(content=content):
            return content
        case AssistantMessage(content=content):
            return content or ""
        case ToolResultMessage():
            raise ValueError(f"Not a message of the text protocol: {message!r}")


def _message(message: Message) -> Facts:
    roles = {SystemMessage: "system", UserMessage: "user", AssistantMessage: "assistant"}
    return {"role": roles[type(message)], "content": _content(message)}


async def _first_answer(
    harness: HarnessVersion, board: chess.Board, turn_message: str, answer: str
) -> str:
    """What KingsTurn answers to ``answer`` as the first reply of the Turn."""
    record: TurnRecord = await play_turn(
        _agent(harness), board, turn_message, ScriptedModel([answer, ANSWERS[2]]), McpToolServer()
    )
    first = record.tool_calls[0] if record.tool_calls else None
    if first is None or first.validity != ToolCallValidity.MALFORMED:
        raise RuntimeError(f"KingsTurn did not refuse {answer!r} as malformed: {first}")
    return first.result


def _refused() -> Facts:
    board = _board_after(REFUSED)
    outcome = BoardTurnTools(board).submit_move(REFUSED_MOVE)
    if not isinstance(outcome, IllegalMoveAttempt):
        raise RuntimeError(f"{REFUSED_MOVE} was not refused: {outcome.result}")
    return {
        "fen": board.fen(),
        "move": REFUSED_MOVE,
        "result": outcome.result,
        "kind": str(outcome.kind),
        "legalMoves": sorted(board.san(move) for move in board.legal_moves),
    }


def _game() -> Facts:
    board = chess.Board()
    moves: list[Facts] = []
    for san in GAME:
        move = board.parse_san(san)
        moves.append(
            {"san": san, "uci": move.uci(), "side": side_name(board.turn), "fenBefore": board.fen()}
        )
        board.push(move)
    outcome = game_outcome(board)
    if outcome is None:
        raise RuntimeError("The example Game does not end")
    return {
        "moves": moves,
        "finalFen": board.fen(),
        "ending": str(outcome.termination),
        "winner": None if outcome.winner is None else side_name(outcome.winner),
    }
