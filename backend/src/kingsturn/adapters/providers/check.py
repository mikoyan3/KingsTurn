"""Model-access check (spec #14, Step 0): what does each lineup Model's deployment accept?

Four probes per Model: a plain reply (is it reachable?), a native tool call, a request shaped like
a Turn under the ``text`` Tool-call protocol (#139), and a native request offering two Tools (#232).
The ``text`` probe shows whether the deployment accepts the stop sequence every ``text`` model call
carries, and whether the reply holds a well-formed tool call block. It is one request, not a measure
of the malformed-call rate. The two-Tool probe shows a Provider limit on native Tools, such as
Foundry's one Tool for Llama-3.3-70B (``LineupModel.max_native_tools``).

The Models it checks are the domain lineup (``domain/lineup.py``); record a new run's results there
and in ``docs/thesis/experiments.md``. Spends real tokens (a few cents). Run by hand, never in CI::

    uv run python -m kingsturn.adapters.providers.check [--record DIR]

Needs ``KINGSTURN_FOUNDRY_ENDPOINT`` and either an Azure CLI sign-in with a data-plane role on the
Foundry resource, or ``KINGSTURN_FOUNDRY_API_KEY``. ``--record`` saves every raw response as JSON,
which is how the adapter's contract-test fixtures are produced.

One file on purpose: the probes, what they send and the table they fill are read together.
"""

import argparse
import json
from collections.abc import Iterable
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path

import anyio
import chess

from kingsturn.adapters.providers.foundry import foundry_client
from kingsturn.application.ports.model_client import (
    FinishReason,
    FunctionDefinition,
    MalformedResponse,
    ModelClient,
    ModelClientNotConfigured,
    ModelRequest,
    ModelRequestRejected,
    ModelResponse,
    ProviderUnavailable,
    SystemMessage,
    UserMessage,
)
from kingsturn.application.text_protocol import STOP_SEQUENCES, text_system_prompt
from kingsturn.config import get_settings
from kingsturn.domain.harness import TurnSituation, render_turn_message
from kingsturn.domain.lineup import LINEUP, LineupModel
from kingsturn.domain.pricing import CURRENT_PRICE_TABLE
from kingsturn.domain.sides import side_name
from kingsturn.domain.text_tool_calls import (
    MalformedBlock,
    NoToolCall,
    TextToolCall,
    parse_reply,
)
from kingsturn.domain.tools import GET_LEGAL_MOVES, SUBMIT_MOVE

SUBMIT_MOVE_FUNCTION = FunctionDefinition(
    name=SUBMIT_MOVE,
    description="Submit your chess move in SAN (e.g. Nf3) or UCI (e.g. g1f3). Ends your turn.",
    parameters={
        "type": "object",
        "properties": {"move": {"type": "string", "description": "The move in SAN or UCI."}},
        "required": ["move"],
    },
)

# The second Tool of the two-Tool probe (#232): a short Tool shaped like ``get_legal_moves``, not a
# copy of the Observe Tool (no optional ``square``). It tests the count of Tools, nothing else.
GET_LEGAL_MOVES_FUNCTION = FunctionDefinition(
    name=GET_LEGAL_MOVES,
    description="List the legal moves in SAN.",
    parameters={"type": "object", "properties": {}, "required": []},
)

TOOL_PROMPT = (
    "You are playing chess as White. Position (FEN): "
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1. "
    "Choose your move and submit it by calling the submit_move tool."
)

# The ``text`` probe's own short Harness content; the protocol's instructions and stop sequence come
# from ``application/text_protocol.py``, as in a real Turn.
TEXT_SYSTEM_PROMPT = "You are playing a game of chess."
TEXT_TURN_MESSAGE_TEMPLATE = (
    "Position (FEN): {fen}\n"
    "You play {side_to_move}. It is move {move_number}.\n"
    "Submit your move with the submit_move tool."
)

# Output tokens a check may use: a reasoning Model spends most of its budget before it answers.
REASONING_OUTPUT_TOKENS = 4000
PLAIN_OUTPUT_TOKENS = 300
# Widest cell text in the printed table, so one long error does not break the Markdown layout.
MAX_CELL_CHARS = 80
MAX_TOOL_CALL_CELL_CHARS = 60
# Wider: holds the longest message the Foundry adapter gives a rejection (the first 200 characters
# of the body), because the reason the ``text`` probe was rejected is the result.
MAX_TEXT_CELL_CHARS = 240
# The cell of a probe that was not made.
NOT_PROBED = "-"


@dataclass(slots=True)
class CheckResult:
    deployment: str
    reachable: str = NOT_PROBED
    native_tool_call: str = NOT_PROBED
    native_two_tools: str = NOT_PROBED
    text_protocol: str = NOT_PROBED
    input_tokens: int = 0
    output_tokens: int = 0
    reasoning_tokens: int = 0
    cost_usd: Decimal = Decimal(0)


def _record(directory: Path | None, name: str, raw: str) -> None:
    if directory is not None:
        directory.mkdir(parents=True, exist_ok=True)
        try:
            text = json.dumps(json.loads(raw), indent=2, ensure_ascii=False) + "\n"
        except json.JSONDecodeError:
            text = raw  # keep non-JSON bodies as they came
        (directory / f"{name}.json").write_text(text, encoding="utf-8")


def _count(result: CheckResult, model: LineupModel, response: ModelResponse) -> None:
    usage = response.usage
    result.input_tokens += usage.input_tokens
    result.output_tokens += usage.output_tokens
    result.reasoning_tokens += usage.reasoning_tokens
    cost = CURRENT_PRICE_TABLE.cost(
        model.deployment, usage.input_tokens, usage.output_tokens, usage.reasoning_tokens
    )
    result.cost_usd += cost or Decimal(0)


async def check_model(client: ModelClient, model: LineupModel, record: Path | None) -> CheckResult:
    """Run the plain-reply, native-tool-call, ``text`` and two-Tool probes for one deployment.

    An unreachable Model gets no further probe. One that rejects native tools still gets the
    ``text`` probe: it may be able to play on ``text`` only. Only a Model that made a native tool
    call gets the two-Tool probe, which shows whether it may be offered more than one Tool (#232).
    """
    result = CheckResult(model.deployment)
    budget = REASONING_OUTPUT_TOKENS if model.reasoning else PLAIN_OUTPUT_TOKENS
    if not await _plain_probe(client, model, budget, result, record):
        return result
    native_works = await _native_probe(client, model, budget, result, record)
    result.text_protocol = await _text_probe_outcome(client, model, budget, result, record)
    if native_works:
        result.native_two_tools = await _two_tools_outcome(client, model, budget, result, record)
    return result


async def _plain_probe(
    client: ModelClient, model: LineupModel, budget: int, result: CheckResult, record: Path | None
) -> bool:
    """Whether the deployment answers at all, written to ``result`` and returned."""
    try:
        response = await client.complete(
            ModelRequest(
                model=model.deployment,
                messages=(UserMessage("Reply with the single word: ready"),),
                max_output_tokens=budget,
            )
        )
    except (ProviderUnavailable, ModelRequestRejected, ModelClientNotConfigured) as error:
        result.reachable = f"no ({error})"[:MAX_CELL_CHARS]
        return False
    _count(result, model, response)
    _record(record, f"{model.deployment}-plain", response.raw_response)
    result.reachable = "yes"
    return True


async def _native_probe(
    client: ModelClient, model: LineupModel, budget: int, result: CheckResult, record: Path | None
) -> bool:
    """Whether the deployment makes a native tool call, written to ``result`` and returned."""
    try:
        response = await client.complete(
            ModelRequest(
                model=model.deployment,
                messages=(UserMessage(TOOL_PROMPT),),
                functions=(SUBMIT_MOVE_FUNCTION,),
                max_output_tokens=budget,
            )
        )
    except ModelRequestRejected as error:
        _record(record, f"{model.deployment}-tools-rejected", error.raw_response)
        result.native_tool_call = f"rejected (HTTP {error.status_code})"
        return False
    except ProviderUnavailable as error:
        result.native_tool_call = f"provider unavailable ({error})"[:MAX_CELL_CHARS]
        return False
    except ModelClientNotConfigured as error:
        # E.g. the sign-in expired mid-run: the results so far are still printed.
        result.native_tool_call = f"no access ({error})"[:MAX_CELL_CHARS]
        return False
    _count(result, model, response)
    _record(record, f"{model.deployment}-tool-call", response.raw_response)
    if not response.tool_calls:
        result.native_tool_call = "no tool call (answered in text)"
        return False
    call = response.tool_calls[0]
    result.native_tool_call = f"yes: {call.name}({call.arguments})"[:MAX_TOOL_CALL_CELL_CHARS]
    return True


async def _text_probe_outcome(
    client: ModelClient, model: LineupModel, budget: int, result: CheckResult, record: Path | None
) -> str:
    """Whether the deployment can ask for a Tool under the ``text`` protocol."""
    try:
        response = await client.complete(
            ModelRequest(
                model=model.deployment,
                messages=(
                    SystemMessage(text_system_prompt(TEXT_SYSTEM_PROMPT, (SUBMIT_MOVE_FUNCTION,))),
                    UserMessage(_start_position_turn_message()),
                ),
                max_output_tokens=budget,
                stop=STOP_SEQUENCES,
            )
        )
        _count(result, model, response)
        _record(record, f"{model.deployment}-text", response.raw_response)
        return _text_outcome(response)[:MAX_TEXT_CELL_CHARS]
    except MalformedResponse as error:
        # A kind of ``ModelRequestRejected``, but the Provider answered 200: nothing was refused.
        _record(record, f"{model.deployment}-text-unreadable", error.raw_response)
        return f"unreadable reply ({error})"[:MAX_TEXT_CELL_CHARS]
    except ModelRequestRejected as error:
        _record(record, f"{model.deployment}-text-rejected", error.raw_response)
        return f"rejected ({error})"[:MAX_TEXT_CELL_CHARS]
    except ProviderUnavailable as error:
        return f"provider unavailable ({error})"[:MAX_TEXT_CELL_CHARS]
    except ModelClientNotConfigured as error:
        return f"no access ({error})"[:MAX_TEXT_CELL_CHARS]


async def _two_tools_outcome(
    client: ModelClient, model: LineupModel, budget: int, result: CheckResult, record: Path | None
) -> str:
    """Whether the deployment accepts a native request that offers two Tools (#232)."""
    try:
        response = await client.complete(
            ModelRequest(
                model=model.deployment,
                messages=(UserMessage(TOOL_PROMPT),),
                functions=(SUBMIT_MOVE_FUNCTION, GET_LEGAL_MOVES_FUNCTION),
                max_output_tokens=budget,
            )
        )
    except MalformedResponse as error:
        _record(record, f"{model.deployment}-two-tools-unreadable", error.raw_response)
        return f"unreadable reply ({error})"[:MAX_TEXT_CELL_CHARS]
    except ModelRequestRejected as error:
        # The reason is the result: Foundry names the limit in its message (UnsupportedToolUse).
        _record(record, f"{model.deployment}-two-tools-rejected", error.raw_response)
        return f"rejected ({error})"[:MAX_TEXT_CELL_CHARS]
    except ProviderUnavailable as error:
        return f"provider unavailable ({error})"[:MAX_CELL_CHARS]
    except ModelClientNotConfigured as error:
        return f"no access ({error})"[:MAX_CELL_CHARS]
    _count(result, model, response)
    _record(record, f"{model.deployment}-two-tools", response.raw_response)
    return "accepted"


def _text_outcome(response: ModelResponse) -> str:
    """What an accepted ``text`` probe answered, read by the Agent loop's own parser."""
    stopped = response.finish_reason == FinishReason.STOP
    parsed = parse_reply(response.content or "", (SUBMIT_MOVE,), stopped=stopped)
    match parsed:
        case TextToolCall(name=name, arguments=arguments):
            return f"accepted, well-formed block: {name}({arguments})"
        case MalformedBlock(reason=reason):
            return f"accepted, malformed block: {reason}"
        case NoToolCall():
            return f"accepted, no block (finish reason: {response.finish_reason})"


def _start_position_turn_message() -> str:
    board = chess.Board()
    return render_turn_message(
        TEXT_TURN_MESSAGE_TEMPLATE,
        TurnSituation(
            fen=board.fen(),
            side_to_move=side_name(board.turn),
            move_number=board.fullmove_number,
            opponent_last_move=None,
        ),
    )


def results_table(results: Iterable[CheckResult]) -> str:
    """The results as the Markdown table recorded in ``docs/thesis/experiments.md``."""
    header = (
        "Deployment",
        "Reachable",
        "Native tool call",
        "Two native Tools",
        "`text` protocol",
        "Tokens in / out (reasoning)",
        "~ Cost USD",
    )
    rows = [
        (
            r.deployment,
            r.reachable,
            r.native_tool_call,
            r.native_two_tools,
            r.text_protocol,
            f"{r.input_tokens} / {r.output_tokens} ({r.reasoning_tokens})",
            f"{r.cost_usd:.4f}",
        )
        for r in results
    ]
    return "\n".join(table_row(row) for row in (header, ("---",) * len(header), *rows))


def table_row(cells: Iterable[str]) -> str:
    """One Markdown table row: a Provider message may hold line breaks and pipes."""
    safe = (" ".join(cell.split()).replace("|", r"\|") for cell in cells)
    return f"| {' | '.join(safe)} |"


async def _main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--record", type=Path, help="save raw responses as JSON in this folder")
    args = parser.parse_args()

    settings = get_settings()
    if settings.foundry_endpoint is None:
        parser.error("KINGSTURN_FOUNDRY_ENDPOINT is not set")
    client = foundry_client(settings.foundry_endpoint, settings.foundry_api_key)

    results = [await check_model(client, model, args.record) for model in LINEUP]
    print(results_table(results))
    total = sum(r.cost_usd for r in results)
    print(f"\nTotal ~ ${total:.4f} (Price table {CURRENT_PRICE_TABLE.version})")
    return 0


def main() -> int:
    return anyio.run(_main)


if __name__ == "__main__":
    raise SystemExit(main())
