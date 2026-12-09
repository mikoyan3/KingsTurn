"""Model-access check (spec #14, Step 0): is every lineup Model reachable, with native tool calls?

Spends real tokens (a few cents). Run by hand, never in CI::

    uv run python -m kingsturn.adapters.providers.check [--record DIR]

Needs ``KINGSTURN_FOUNDRY_ENDPOINT`` and either an Azure CLI sign-in with a data-plane role on the
Foundry resource, or ``KINGSTURN_FOUNDRY_API_KEY``. ``--record`` saves every raw response as JSON,
which is how the adapter's contract-test fixtures are produced.
"""

import argparse
import json
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path

import anyio

from kingsturn.adapters.providers.foundry import FoundryModelClient, entra_token_provider
from kingsturn.application.ports.model_client import (
    FunctionDefinition,
    ModelClient,
    ModelClientNotConfigured,
    ModelRequest,
    ModelRequestRejected,
    ModelResponse,
    ProviderUnavailable,
    UserMessage,
)
from kingsturn.application.ports.tools import SUBMIT_MOVE as SUBMIT_MOVE_TOOL_NAME
from kingsturn.config import get_settings
from kingsturn.domain.pricing import PRICE_TABLE_V1


@dataclass(frozen=True)
class LineupModel:
    """A deployment to check. Prices come from the domain Price table (v1, UNVERIFIED)."""

    deployment: str
    reasoning: bool


LINEUP = (
    LineupModel("gpt-4.1-mini", reasoning=False),
    LineupModel("Llama-3.3-70B-Instruct", reasoning=False),
    LineupModel("gpt-oss-120b", reasoning=True),
)

SUBMIT_MOVE = FunctionDefinition(
    name=SUBMIT_MOVE_TOOL_NAME,
    description="Submit your chess move in SAN (e.g. Nf3) or UCI (e.g. g1f3). Ends your turn.",
    parameters={
        "type": "object",
        "properties": {"move": {"type": "string", "description": "The move in SAN or UCI."}},
        "required": ["move"],
    },
)

TOOL_PROMPT = (
    "You are playing chess as White. Position (FEN): "
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1. "
    "Choose your move and submit it by calling the submit_move tool."
)

# Output tokens a check may use: a reasoning Model spends most of its budget before it answers.
REASONING_OUTPUT_TOKENS = 4000
PLAIN_OUTPUT_TOKENS = 300
# Widest cell text in the printed table, so one long error does not break the Markdown layout.
MAX_CELL_CHARS = 80
MAX_TOOL_CALL_CELL_CHARS = 60


@dataclass(slots=True)
class CheckResult:
    deployment: str
    reachable: str = "-"
    native_tool_call: str = "-"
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
    cost = PRICE_TABLE_V1.cost(
        model.deployment, usage.input_tokens, usage.output_tokens, usage.reasoning_tokens
    )
    result.cost_usd += cost or Decimal(0)


async def check_model(client: ModelClient, model: LineupModel, record: Path | None) -> CheckResult:
    """Run the plain-reply and native-tool-call checks for one deployment."""
    result = CheckResult(model.deployment)
    budget = REASONING_OUTPUT_TOKENS if model.reasoning else PLAIN_OUTPUT_TOKENS
    try:
        plain = await client.complete(
            ModelRequest(
                model=model.deployment,
                messages=(UserMessage("Reply with the single word: ready"),),
                max_output_tokens=budget,
            )
        )
        _count(result, model, plain)
        _record(record, f"{model.deployment}-plain", plain.raw_response)
        result.reachable = "yes"
    except (ProviderUnavailable, ModelRequestRejected, ModelClientNotConfigured) as error:
        result.reachable = f"no ({error})"[:MAX_CELL_CHARS]
        return result

    try:
        tooled = await client.complete(
            ModelRequest(
                model=model.deployment,
                messages=(UserMessage(TOOL_PROMPT),),
                functions=(SUBMIT_MOVE,),
                max_output_tokens=budget,
            )
        )
        _count(result, model, tooled)
        _record(record, f"{model.deployment}-tool-call", tooled.raw_response)
        if tooled.tool_calls:
            call = tooled.tool_calls[0]
            shown = f"yes: {call.name}({call.arguments})"
            result.native_tool_call = shown[:MAX_TOOL_CALL_CELL_CHARS]
        else:
            result.native_tool_call = "no tool call (answered in text)"
    except ModelRequestRejected as error:
        _record(record, f"{model.deployment}-tools-rejected", error.raw_response)
        result.native_tool_call = f"rejected (HTTP {error.status_code})"
    except ProviderUnavailable as error:
        result.native_tool_call = f"provider unavailable ({error})"[:MAX_CELL_CHARS]
    return result


async def _main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--record", type=Path, help="save raw responses as JSON in this folder")
    args = parser.parse_args()

    settings = get_settings()
    if settings.foundry_endpoint is None:
        parser.error("KINGSTURN_FOUNDRY_ENDPOINT is not set")
    api_key = settings.foundry_api_key.get_secret_value() if settings.foundry_api_key else None
    client = FoundryModelClient(
        endpoint=settings.foundry_endpoint,
        api_key=api_key,
        token_provider=None if api_key else entra_token_provider(),
    )

    results = [await check_model(client, model, args.record) for model in LINEUP]
    print(
        "| Deployment | Reachable | Native tool call | Tokens in / out (reasoning) | ~ Cost USD |"
    )
    print("| --- | --- | --- | --- | --- |")
    for r in results:
        print(
            f"| {r.deployment} | {r.reachable} | {r.native_tool_call} | "
            f"{r.input_tokens} / {r.output_tokens} ({r.reasoning_tokens}) | {r.cost_usd:.4f} |"
        )
    print(f"\nTotal ~ ${sum(r.cost_usd for r in results):.4f} (approximate, unverified prices)")
    return 0


def main() -> int:
    return anyio.run(_main)


if __name__ == "__main__":
    raise SystemExit(main())
