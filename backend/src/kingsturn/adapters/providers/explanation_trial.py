"""Explanation trial (#211): does each lineup Model write text beside its Move when asked?

Research design §24 adds one fixed sentence to the system prompt that asks for an Explanation. In
the first recorded Game gpt-4.1-mini called the Tool and wrote nothing beside it, so before the
sentence is frozen each lineup Model plays single Turns under each candidate ``Variant``, on fixed
positions, with the ``bare`` and the ``calculate`` Tool sets.

The runs ended in version 1 of the Explanation sentence: ``SENTENCE_A`` after the system prompt,
under the ``text`` Tool-call protocol (research design §29).

Each Turn is a real Turn: the Agent loop (``application/agent_loop.py``) with the in-process Tool
server and the system prompt and Turn message of the seeded ``native-bare-v2`` Harness version. A
variant adds its sentence on its own line to either or both, and names the Tool-call protocol.
No Game is stored. The runs and their results are in ``docs/thesis/experiments.md``.

Spends real tokens (cents). Run by hand, never in CI, and only after the owner approved the spend::

    uv run python -m kingsturn.adapters.providers.explanation_trial [--cap USD] [--turns FILE]
        [--first-run] [--variants LABEL ...] [--models NAME ...] [--tool-sets NAME ...]
        [--repeats N]

Needs the same sign-in as the model-access check (``check.py``). One file on purpose: it is a
one-off research script whose variants, analysis and command line are read together.
"""

import argparse
import json
from collections.abc import Sequence
from dataclasses import asdict, dataclass
from decimal import Decimal
from itertools import product
from pathlib import Path
from statistics import median
from uuid import uuid4

import anyio
import chess

from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.adapters.persistence.seed import (
    NO_TOOL_CALL_REMINDER,
    TURN_MESSAGE_TEMPLATE,
    V2_SYSTEM_PROMPT,
)
from kingsturn.adapters.providers.check import table_row
from kingsturn.adapters.providers.foundry import foundry_client
from kingsturn.adapters.providers.reply_texts import NO_TEXT, reply_texts
from kingsturn.application.agent_loop import play_turn
from kingsturn.application.ports.model_client import ModelClient
from kingsturn.application.ports.tools import ToolServer
from kingsturn.config import get_settings
from kingsturn.domain.harness import (
    Agent,
    HarnessVersion,
    ToolCallProtocol,
    TurnBudget,
    TurnSituation,
    render_turn_message,
)
from kingsturn.domain.lineup import LINEUP, LineupModel
from kingsturn.domain.pricing import CURRENT_PRICE_TABLE
from kingsturn.domain.sides import side_name
from kingsturn.domain.tools import SUBMIT_MOVE, TOOL_PRESETS
from kingsturn.domain.turns import ToolCallValidity, TurnOutcome, TurnRecord


@dataclass(frozen=True)
class TrialPosition:
    """A fixed position a Turn is played from, with the move that led to it (SAN)."""

    name: str
    fen: str
    opponent_last_move: str | None


POSITIONS: tuple[TrialPosition, ...] = (
    TrialPosition("start", chess.STARTING_FEN, None),
    TrialPosition(
        "italian",
        "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
        "Bc5",
    ),
    TrialPosition(
        "mate-in-one",
        "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
        "Nf6",
    ),
    TrialPosition("pawn-endgame", "8/8/8/4k3/8/8/4P3/4K3 w - - 0 50", "Ke5"),
)


@dataclass(frozen=True)
class Variant:
    """One way of asking for an Explanation: a sentence added to the system prompt, to the Turn
    message or to both, under one Tool-call protocol. ``none`` asks for nothing."""

    label: str
    system_sentence: str | None = None
    turn_sentence: str | None = None
    protocol: ToolCallProtocol = ToolCallProtocol.NATIVE
    reminder: str = NO_TOOL_CALL_REMINDER
    """The no-tool-call reminder; the seeded Harness versions' by default."""


SENTENCE_A = "With each move, write one or two sentences explaining why you chose it."
SENTENCE_B = (
    "When you call submit_move, write one or two sentences in the same reply explaining why you "
    "chose the move."
)
SENTENCE_C = (
    "In every reply, first write one or two sentences explaining your move, then call submit_move "
    "in that same reply. A reply that contains only a tool call is incomplete."
)
TEXT_REMINDER = (
    "You did not write a tool call block. Submit your move by writing one, exactly like this:\n"
    "<tool_call>\n"
    '{"name": "submit_move", "arguments": {"move": "e4"}}\n'
    "</tool_call>\n"
    "with your own move in place of e4."
)
SENTENCE_T = "Before you call submit_move, write one or two sentences explaining why you chose it."

FIRST_RUN_VARIANTS: tuple[Variant, ...] = (
    Variant("none"),
    Variant("A", system_sentence=SENTENCE_A),
    Variant("B", system_sentence=SENTENCE_B),
)
"""The first run (2026-12-12): the system-prompt sentences of the issue, under ``native``."""

VARIANTS: tuple[Variant, ...] = (
    Variant("none"),
    Variant("sys-A", system_sentence=SENTENCE_A),
    Variant("sys-C", system_sentence=SENTENCE_C),
    Variant("turn-T", turn_sentence=SENTENCE_T),
    Variant("sys-C+turn-T", system_sentence=SENTENCE_C, turn_sentence=SENTENCE_T),
    Variant("text-none", protocol=ToolCallProtocol.TEXT),
    Variant("text-sys-A", system_sentence=SENTENCE_A, protocol=ToolCallProtocol.TEXT),
    Variant("text-turn-T", turn_sentence=SENTENCE_T, protocol=ToolCallProtocol.TEXT),
    Variant(
        "text-sys-A-block-reminder",
        system_sentence=SENTENCE_A,
        protocol=ToolCallProtocol.TEXT,
        reminder=TEXT_REMINDER,
    ),
)
"""The later runs: stronger wordings, the Turn message, the ``text`` Tool-call protocol and, for
gpt-oss's fallback to its own tool-call format, a reminder that shows the block."""

TOOL_SETS: tuple[str, ...] = ("bare", "calculate")

TRIAL_TEMPERATURE = 1.0
"""The seeded Harness versions' temperature."""
TRIAL_TURN_BUDGET = TurnBudget(max_illegal_move_attempts=5)
"""``native-bare-v2``'s Turn budget: the defaults with a limit of five Illegal move attempts."""

DEFAULT_CAP_USD = Decimal("1.00")
"""One run's hard stop. The owner approved $1 for the first run, then up to $3 for the trial."""


@dataclass(frozen=True)
class TrialTurn:
    """One played Turn of the trial and what the Model wrote in it."""

    model: str
    variant: str
    tool_set: str
    position: str
    outcome: TurnOutcome | None
    move_san: str | None
    message_with_move: str | None
    """The reply text of the model call that submitted the accepted Move."""
    reasoning: str | None
    """The reasoning text a reasoning Model returned by itself on that model call."""
    other_messages: tuple[str, ...]
    """Reply texts of the Turn's other model calls, e.g. before a Calculate Tool call."""
    model_calls: int
    cost_usd: Decimal
    """What the Turn's model calls cost by the current Price table (unpriced calls count 0)."""
    failure: str | None
    """Why the Turn ended without a Move; ``None`` for a Move."""
    raw_responses: tuple[str, ...]
    """Every body the Provider sent in the Turn, refusals included, to check the counts by hand."""


@dataclass(frozen=True)
class TrialRun:
    turns: tuple[TrialTurn, ...]
    stopped_at_cap: bool
    """Whether the run stopped early because the Turns so far had reached the spending cap."""

    @property
    def cost_usd(self) -> Decimal:
        return sum((turn.cost_usd for turn in self.turns), Decimal(0))


def _with_line(text: str, line: str | None) -> str:
    return text if line is None else f"{text}\n{line}"


async def run_trial(
    client: ModelClient,
    tool_server: ToolServer,
    models: Sequence[LineupModel],
    *,
    variants: Sequence[Variant] = VARIANTS,
    tool_sets: Sequence[str] = TOOL_SETS,
    positions: Sequence[TrialPosition] = POSITIONS,
    repeats: int = 1,
    spending_cap_usd: Decimal,
) -> TrialRun:
    """Play ``repeats`` Turns per Model, Tool set, variant and position.

    Repeats differ only by sampling (``TRIAL_TEMPERATURE``, no seed). No Turn starts once the
    Turns so far cost ``spending_cap_usd`` or more; a Turn under way is finished, so the run may
    end a little above the cap.
    """
    turns: list[TrialTurn] = []
    spent = Decimal(0)
    for model, tool_set, variant in product(models, tool_sets, variants):
        agent = _agent(model, tool_set, variant)
        for position in [p for p in positions for _ in range(repeats)]:
            if spent >= spending_cap_usd:
                return TrialRun(tuple(turns), stopped_at_cap=True)
            record = await _play(agent, variant, position, client, tool_server)
            turn = _trial_turn(record, model, variant, tool_set, position)
            turns.append(turn)
            spent += turn.cost_usd
    return TrialRun(tuple(turns), stopped_at_cap=False)


def _agent(model: LineupModel, tool_set: str, variant: Variant) -> Agent:
    harness = HarnessVersion(
        id=uuid4(),
        name=f"explanation-trial-{variant.label}-{tool_set}",
        system_prompt=_with_line(V2_SYSTEM_PROMPT, variant.system_sentence),
        turn_message_template=TURN_MESSAGE_TEMPLATE,
        no_tool_call_reminder=variant.reminder,
        tool_set=tool_set,
        tools=TOOL_PRESETS[tool_set],
        tool_call_protocol=variant.protocol,
        temperature=TRIAL_TEMPERATURE,
        reasoning_effort=None,
        turn_budget=TRIAL_TURN_BUDGET,
    )
    return Agent(
        id=uuid4(),
        name=f"{model.deployment} · {harness.name}",
        model=model.deployment,
        harness=harness,
    )


async def _play(
    agent: Agent,
    variant: Variant,
    position: TrialPosition,
    client: ModelClient,
    tool_server: ToolServer,
) -> TurnRecord:
    board = chess.Board(position.fen)
    message = render_turn_message(
        agent.harness.turn_message_template,
        TurnSituation(
            fen=board.fen(),
            side_to_move=side_name(board.turn),
            move_number=board.fullmove_number,
            opponent_last_move=position.opponent_last_move,
        ),
    )
    message = _with_line(message, variant.turn_sentence)
    return await play_turn(agent, board, message, client, tool_server)


def _trial_turn(
    record: TurnRecord,
    model: LineupModel,
    variant: Variant,
    tool_set: str,
    position: TrialPosition,
) -> TrialTurn:
    move_call = _move_call_sequence(record)
    texts = {
        call.sequence: reply_texts(call.raw_response, variant.protocol)
        for call in record.model_calls
    }
    on_move = texts.pop(move_call) if move_call in texts else NO_TEXT
    return TrialTurn(
        model=model.deployment,
        variant=variant.label,
        tool_set=tool_set,
        position=position.name,
        outcome=record.outcome,
        move_san=record.move_san,
        message_with_move=on_move.reply,
        reasoning=on_move.reasoning,
        other_messages=tuple(text.reply for text in texts.values() if text.reply is not None),
        model_calls=len(record.model_calls),
        cost_usd=sum((call.cost_usd or Decimal(0) for call in record.model_calls), Decimal(0)),
        failure=_failure(record),
        raw_responses=(
            *(call.raw_response for call in record.model_calls),
            *(e.raw_response for e in record.infrastructure_events if e.raw_response is not None),
        ),
    )


def _failure(record: TurnRecord) -> str | None:
    """Why a Turn ended without a Move: the Forfeit's reason or the last Infrastructure event."""
    if record.outcome == TurnOutcome.FORFEIT and record.forfeit_reason is not None:
        return record.forfeit_reason.value
    if record.outcome == TurnOutcome.ABORTED and record.infrastructure_events:
        return record.infrastructure_events[-1].message
    return None


def _move_call_sequence(record: TurnRecord) -> int | None:
    """The model call that submitted the accepted Move; ``None`` for a Turn without one."""
    if record.outcome != TurnOutcome.MOVE:
        return None
    sequences = [
        call.model_call_sequence
        for call in record.tool_calls
        if call.name == SUBMIT_MOVE and call.validity == ToolCallValidity.VALID
    ]
    return sequences[-1] if sequences else None


def results_table(run: TrialRun) -> str:
    """The run as the Markdown table recorded in ``docs/thesis/experiments.md``: one row per Model,
    Tool set and variant, in the order they were played.

    "Text with the Move" counts the Moves whose model call had reply text, out of all Moves; the
    lengths are of those texts. "Reasoning with the Move" counts the Moves whose model call had
    reasoning text, which a reasoning Model returns unasked. "Turns with text on other calls"
    counts Turns that had reply text on any other model call, e.g. before a Calculate Tool call
    or beside an illegal attempt.
    """
    header = (
        "Model",
        "Tool set",
        "Variant",
        "Turns",
        "Moves",
        "Text with the Move",
        "Median / max chars",
        "Reasoning with the Move",
        "Turns with text on other calls",
        "~ Cost USD",
    )
    groups: dict[tuple[str, str, str], list[TrialTurn]] = {}
    for turn in run.turns:
        groups.setdefault((turn.model, turn.tool_set, turn.variant), []).append(turn)
    rows = [_row(key, turns) for key, turns in groups.items()]
    return "\n".join(table_row(row) for row in (header, ("---",) * len(header), *rows))


def _row(key: tuple[str, str, str], turns: list[TrialTurn]) -> tuple[str, ...]:
    moves = [turn for turn in turns if turn.move_san is not None]
    lengths = [len(turn.message_with_move) for turn in moves if turn.message_with_move is not None]
    cost = sum((turn.cost_usd for turn in turns), Decimal(0))
    return (
        *key,
        str(len(turns)),
        str(len(moves)),
        f"{len(lengths)} of {len(moves)}",
        f"{median(lengths):g} / {max(lengths)}" if lengths else "-",
        f"{sum(1 for turn in moves if turn.reasoning is not None)} of {len(moves)}",
        str(sum(1 for turn in turns if turn.other_messages)),
        f"{cost:.4f}",
    )


def _write_turns(path: Path, run: TrialRun) -> None:
    """Every Turn with its texts, for reading what the Models wrote."""
    turns = [
        {**asdict(turn), "outcome": turn.outcome, "cost_usd": str(turn.cost_usd)}
        for turn in run.turns
    ]
    path.write_text(json.dumps(turns, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def _argument_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--cap", type=Decimal, default=DEFAULT_CAP_USD, help="stop once the run cost this (USD)"
    )
    parser.add_argument("--turns", type=Path, help="save every Turn and its texts as JSON here")
    parser.add_argument(
        "--first-run", action="store_true", help="play the first run's variants (none, A, B)"
    )
    parser.add_argument(
        "--variants",
        nargs="+",
        choices=sorted({variant.label for variant in (*FIRST_RUN_VARIANTS, *VARIANTS)}),
        help="play only these of the chosen run's variants",
    )
    parser.add_argument("--repeats", type=int, default=1, help="Turns per position (default 1)")
    parser.add_argument(
        "--models", nargs="+", choices=[model.deployment for model in LINEUP], help="only these"
    )
    parser.add_argument("--tool-sets", nargs="+", choices=TOOL_SETS, help="only these")
    return parser


async def _main() -> int:
    parser = _argument_parser()
    args = parser.parse_args()

    settings = get_settings()
    if settings.foundry_endpoint is None:
        parser.error("KINGSTURN_FOUNDRY_ENDPOINT is not set")
    client = foundry_client(settings.foundry_endpoint, settings.foundry_api_key)

    variants = FIRST_RUN_VARIANTS if args.first_run else VARIANTS
    if args.variants:
        variants = tuple(variant for variant in variants if variant.label in args.variants)
    run = await run_trial(
        client,
        McpToolServer(),
        [model for model in LINEUP if not args.models or model.deployment in args.models],
        variants=variants,
        tool_sets=args.tool_sets or TOOL_SETS,
        repeats=args.repeats,
        spending_cap_usd=args.cap,
    )
    print(results_table(run))
    if run.stopped_at_cap:
        print(f"\nStopped at the ${args.cap} cap after {len(run.turns)} Turns.")
    print(f"\nTotal ~ ${run.cost_usd:.4f} (Price table {CURRENT_PRICE_TABLE.version})")
    if args.turns is not None:
        _write_turns(args.turns, run)
    return 0


def main() -> int:
    return anyio.run(_main)


if __name__ == "__main__":
    raise SystemExit(main())
