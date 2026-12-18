"""REFERENCE: a working draft of the facts generator of the "How it works" page
(docs/thesis/how-it-works-page.md, section 16). It made data/real-turn.json.

Plays the example Turn through KingsTurn's own Agent loop, Tools and parser with a scripted Model, and
judges the example Game with the Referee. Runs inside the api container, whose image has Stockfish 15.1:
`docker compose run --rm --no-deps -T api uv run python - < <this file>`; the JSON is the line after
`@@JSON@@`. The page's own generator takes the Referee's lines as recorded input instead (section 16.1).
"""

import asyncio
import json
from dataclasses import replace
from uuid import UUID

import chess
import chess.engine
import chess.pgn

from kingsturn.adapters.engine.stockfish import StockfishReferee, find_stockfish
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.application.agent_loop import play_turn
from kingsturn.application.harness_versions import STARTING_TURN_MESSAGE_TEMPLATE, starting_values
from kingsturn.application.ports.model_client import (
    AssistantMessage,
    ModelResponse,
    SystemMessage,
    TokenUsage,
    ToolResultMessage,
    UserMessage,
)
from kingsturn.domain.chess_rules import read_move
from kingsturn.domain.harness import Agent
from kingsturn.application.text_protocol import (
    INSTRUCTIONS,
    STOP_SEQUENCES,
    text_system_prompt,
    tool_result_message,
)
from kingsturn.application.turn_tools import BoardTurnTools, run_tool_call
from kingsturn.domain.chess_rules import game_outcome
from kingsturn.domain.harness import TurnSituation, render_turn_message, system_prompt_of
from kingsturn.domain.move_quality import Evaluation, EngineLine, judge_move, totals
from kingsturn.domain.referee import REFEREE_SETTINGS_V1
from kingsturn.domain.sides import side_name
from kingsturn.domain.text_tool_calls import parse_reply
from kingsturn.domain.tools import TOOL_PRESETS

OPENING = ["e4", "e5", "Nf3", "d6", "Bc4", "Bg4", "Nc3", "g6"]
GAME = [*OPENING, "Nxe5", "Bxd1", "Bxf7+", "Ke7", "Nd5#"]


def board_after(sans):
    board = chess.Board()
    for san in sans:
        board.push_san(san)
    return board


def ev_json(evaluation: Evaluation):
    return {"cp": evaluation.centipawns, "mate": evaluation.mate}


async def harness_part():
    harness = replace(starting_values(), tools=TOOL_PRESETS["calculate"], tool_set="calculate")
    board = board_after(OPENING)
    situation = TurnSituation(
        fen=board.fen(),
        side_to_move=side_name(board.turn),
        move_number=board.fullmove_number,
        opponent_last_move="g6",
    )
    turn_message = render_turn_message(harness.turn_message_template, situation)
    server = McpToolServer()
    out = {}
    async with server.open(BoardTurnTools(board, harness.turn_budget.max_note_chars), harness.tools) as session:
        functions = session.functions
        out["functions"] = [
            {"name": f.name, "description": f.description, "parameters": dict(f.parameters)}
            for f in functions
        ]
        out["system_prompt_stored"] = harness.system_prompt
        out["system_prompt_sent"] = text_system_prompt(system_prompt_of(harness), functions)
        out["instructions"] = INSTRUCTIONS
        out["turn_message"] = turn_message
        out["fen"] = board.fen()
        out["stop"] = list(STOP_SEQUENCES)
        out["no_tool_call_reminder"] = harness.no_tool_call_reminder
        out["budget"] = {
            "max_model_calls": harness.turn_budget.max_model_calls,
            "max_output_tokens": harness.turn_budget.max_output_tokens,
            "max_illegal_move_attempts": harness.turn_budget.max_illegal_move_attempts,
            "max_malformed_tool_calls": harness.turn_budget.max_malformed_tool_calls,
            "max_note_chars": harness.turn_budget.max_note_chars,
        }
        out["temperature"] = harness.temperature
        out["protocol"] = str(harness.tool_call_protocol)
        out["tool_set"] = harness.tool_set
        out["tools"] = list(harness.tools)
        offered = [f.name for f in functions]

        # The Model's replies are invented (34.1); everything KingsTurn does with them is real.
        replies = {
            "list": 'Let me see every legal move first.\n<tool_call>\n{"name": "get_legal_moves", "arguments": {}}\n',
            "try": 'Nxe5 looks strong. Let me check it.\n<tool_call>\n{"name": "try_move", "arguments": {"move": "Nxe5"}}\n',
            "submit": '<tool_call>\n{"name": "submit_move", "arguments": {"move": "Nxe5"}}\n',
            "broken": '<tool_call>\n{"name": "submit_move", "arguments": {"move": "Nxe5"}\n',
        }
        steps = {}
        for key, reply in replies.items():
            parsed = parse_reply(reply, offered, stopped=True)
            entry = {"reply": reply, "parsed": type(parsed).__name__}
            if type(parsed).__name__ == "TextToolCall":
                outcome = await run_tool_call(session, parsed.name, parsed.arguments)
                entry["name"] = parsed.name
                entry["arguments"] = parsed.arguments
                entry["outcome"] = type(outcome).__name__
                entry["result"] = outcome.result
                entry["result_message"] = tool_result_message(outcome.result)
            else:
                entry["reason"] = getattr(parsed, "reason", None)
                entry["result"] = f"Malformed tool call: {getattr(parsed, 'reason', '')}"
            steps[key] = entry
        out["steps"] = steps

    # Black's refused try after 6. Bxf7+ (34.2), through Black's own Turn Tools.
    black_board = board_after([*OPENING, "Nxe5", "Bxd1", "Bxf7+"])
    tools = BoardTurnTools(black_board)
    refused = tools.submit_move("Kxf7")
    out["illegal"] = {
        "fen": black_board.fen(),
        "result": refused.result,
        "kind": str(refused.kind),
        "legal_after_check": tools.get_legal_moves().result,
    }
    return out


async def referee_part():
    path = find_stockfish()
    referee = StockfishReferee(path)
    board = chess.Board()
    sans = GAME
    lines = []
    played = []
    positions = [board.copy()]
    for san in sans:
        move = board.parse_san(san)
        played.append((san, move.uci(), board.turn))
        board.push(move)
        positions.append(board.copy())
    for position in positions:
        outcome = game_outcome(position)
        if outcome is not None:
            ev = Evaluation(mate=0) if outcome.winner is not None else Evaluation(centipawns=0)
            lines.append((EngineLine("", ev),))
        else:
            lines.append(await referee.analyse(position.copy(), REFEREE_SETTINGS_V1))
    moves = []
    judgements = {chess.WHITE: [], chess.BLACK: []}
    for index, (san, uci, colour) in enumerate(played):
        before, after = lines[index], lines[index + 1]
        judgement = judge_move(lines=before, played_uci=uci, after=after[0].evaluation)
        judgements[colour].append(judgement)
        pos = positions[index]
        moves.append(
            {
                "ply": index + 1,
                "san": san,
                "uci": uci,
                "colour": side_name(colour),
                "best": pos.san(chess.Move.from_uci(before[0].move_uci)) if before[0].move_uci else None,
                "best_eval": ev_json(before[0].evaluation),
                "second": pos.san(chess.Move.from_uci(before[1].move_uci)) if len(before) > 1 else None,
                "second_eval": ev_json(before[1].evaluation) if len(before) > 1 else None,
                "after_eval": ev_json(after[0].evaluation),
                "class": str(judgement.move_class),
                "wc_before": round(judgement.winning_chances_before, 4),
                "wc_after": round(judgement.winning_chances_after, 4),
                "loss": round(judgement.loss, 4),
                "cpl": judgement.centipawn_loss,
                "accuracy": round(judgement.accuracy, 2),
            }
        )
    white = totals(judgements[chess.WHITE])
    black = totals(judgements[chess.BLACK])
    engine_name = referee.engine
    # The Referee's expected continuation after 5. Nxe5, for display only (same search settings).
    pv_board = positions[len(OPENING) + 1]
    async with asyncio.timeout(120):
        transport, uci = await chess.engine.popen_uci(path)
        await uci.configure({"Threads": 1, "Hash": 64})
        info = await uci.analyse(pv_board, chess.engine.Limit(nodes=1_000_000), multipv=1)
        pv = pv_board.variation_san(info[0]["pv"][:3])
        await uci.quit()
    await referee.aclose()
    return {
        "engine": engine_name,
        "settings": {"nodes": 1_000_000, "hash_mb": 64, "threads": 1, "multipv": 2},
        "moves": moves,
        "white": {"accuracy": round(white.accuracy, 1), "acpl": round(white.average_centipawn_loss, 1)},
        "black": {"accuracy": round(black.accuracy, 1), "acpl": round(black.average_centipawn_loss, 1)},
        "pv_after_nxe5": pv,
    }


REPLIES = [
    # The Model's words are invented (34.1). As a Provider returns them under the `text` protocol:
    # generation stopped at the stop sequence, which is not part of the content.
    'Let me see every legal move first.\n<tool_call>\n{"name": "get_legal_moves", "arguments": {}}\n',
    'Nxe5 looks strong. Let me check it.\n<tool_call>\n{"name": "try_move", "arguments": {"move": "Nxe5"}}\n',
    '<tool_call>\n{"name": "submit_move", "arguments": {"move": "Nxe5"}}\n',
]


class ScriptedModel:
    """Stands in for the Model only: KingsTurn's own Agent loop, parser and Tools do the rest."""

    def __init__(self, replies):
        self.replies = list(replies)
        self.requests = []

    async def complete(self, request):
        self.requests.append(request)
        content = self.replies.pop(0)
        return ModelResponse(
            content=content,
            tool_calls=(),
            finish_reason="stop",
            usage=TokenUsage(0, 0),
            latency_ms=0,
            raw_request="{}",
            raw_response="{}",
        )


def message_json(message):
    match message:
        case SystemMessage(content=content):
            return {"role": "system", "content": content}
        case UserMessage(content=content):
            return {"role": "user", "content": content}
        case AssistantMessage(content=content):
            return {"role": "assistant", "content": content}
        case ToolResultMessage(content=content):
            return {"role": "tool", "content": content}
    return {"role": "?", "content": str(message)}


async def loop_part():
    """The example Turn played by KingsTurn's own Agent loop, with the Model scripted."""
    harness = replace(starting_values(), tools=TOOL_PRESETS["calculate"], tool_set="calculate")
    agent = Agent(id=UUID(int=1), name="gpt-4.1-mini · example", model="gpt-4.1-mini", harness=harness)
    board = board_after(OPENING)
    situation = TurnSituation(fen=board.fen(), side_to_move=side_name(board.turn), move_number=board.fullmove_number, opponent_last_move="g6")
    model = ScriptedModel(REPLIES)
    record = await play_turn(agent, board, render_turn_message(harness.turn_message_template, situation), model, McpToolServer(), seed=7)
    return {
        "calls": [
            {"sequence": i + 1, "messages": [message_json(m) for m in request.messages], "stop": list(request.stop), "max_output_tokens": request.max_output_tokens, "temperature": request.temperature}
            for i, request in enumerate(model.requests)
        ],
        "replies": REPLIES,
        "record": {
            "ply": record.ply,
            "color": record.color,
            "fen_before": record.fen_before,
            "outcome": str(record.outcome),
            "move_uci": record.move_uci,
            "move_san": record.move_san,
            "model_calls": len(record.model_calls),
            "illegal_move_attempts": record.illegal_move_attempts,
            "malformed_tool_calls": record.malformed_tool_calls,
            "tool_calls": [
                {"sequence": c.sequence, "model_call": c.model_call_sequence, "name": c.name, "arguments": c.arguments, "result": c.result, "validity": str(c.validity), "notation_mismatch": c.notation_mismatch}
                for c in record.tool_calls
            ],
        },
    }


def pawn_part():
    board = board_after(OPENING)
    situation = TurnSituation(fen=board.fen(), side_to_move=side_name(board.turn), move_number=board.fullmove_number, opponent_last_move="g6")
    return {
        "template": STARTING_TURN_MESSAGE_TEMPLATE,
        "situation": {"fen": situation.fen, "side_to_move": situation.side_to_move, "move_number": situation.move_number, "opponent_last_move": situation.opponent_last_move},
        "turn_message": render_turn_message(STARTING_TURN_MESSAGE_TEMPLATE, situation),
        "history": BoardTurnTools(board).get_move_history().result,
        "ply": board.ply() + 1,
    }


def rook_part():
    board = board_after(OPENING)
    chosen = read_move(board, "Nxe5")
    after = board.copy()
    after.push(chosen.move)
    game = chess.pgn.Game.from_board(after)
    exporter = chess.pgn.StringExporter(headers=False, variations=False, comments=False)
    return {
        "accepted": BoardTurnTools(board).submit_move("Nxe5").result,
        "uci": chosen.move.uci(),
        "notation_mismatch": chosen.notation_mismatch,
        "fen_after": after.fen(),
        "pgn_after": game.accept(exporter).strip(),
        "outcome_after": None if game_outcome(after) is None else str(game_outcome(after).termination),
    }


def game_part():
    board = chess.Board()
    plies = []
    for san in GAME:
        move = board.parse_san(san)
        plies.append({"san": san, "uci": move.uci(), "colour": side_name(board.turn), "fen_before": board.fen()})
        board.push(move)
    outcome = game_outcome(board)
    return {
        "plies": plies,
        "final_fen": board.fen(),
        "termination": str(outcome.termination),
        "winner": side_name(outcome.winner) if outcome.winner is not None else None,
        "pgn": chess.pgn.Game.from_board(board).accept(chess.pgn.StringExporter(headers=False, variations=False, comments=False)).strip(),
    }


async def main():
    result = {
        "harness": await harness_part(),
        "pawn": pawn_part(),
        "loop": await loop_part(),
        "rook": rook_part(),
        "game": game_part(),
        "referee": await referee_part(),
    }
    print("@@JSON@@" + json.dumps(result))


asyncio.run(main())
