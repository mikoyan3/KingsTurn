"""The Explanation trial (#211), tested at its ``run_trial`` seam and its results table.

The scripted fake Model plays the Turns; the real in-process Tool server runs the Tools, as in a
Game. The real trial is run by hand only, because it spends tokens.
"""

import asyncio
from decimal import Decimal

from fakes import FakeModelClient, Reply, ScriptItem, submit_move, tool_call
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.adapters.persistence.seed import V2_SYSTEM_PROMPT
from kingsturn.adapters.providers.explanation_trial import (
    POSITIONS,
    TrialPosition,
    TrialRun,
    Variant,
    results_table,
    run_trial,
)
from kingsturn.application.ports.model_client import (
    ModelRequestRejected,
    SystemMessage,
    UserMessage,
)
from kingsturn.application.text_protocol import STOP_SEQUENCES
from kingsturn.domain.harness import ToolCallProtocol
from kingsturn.domain.lineup import LineupModel
from kingsturn.domain.turns import TurnOutcome

MODEL = LineupModel(
    "gpt-4.1-mini",
    "GPT-4.1 mini",
    "GPT",
    "OpenAI",
    (ToolCallProtocol.NATIVE,),
    None,
    reasoning=False,
)
START, ITALIAN = POSITIONS[0], POSITIONS[1]
SENTENCE = "Explain your move in one sentence."
ASKED = Variant("S", system_sentence=SENTENCE)
BASELINE = Variant("none")
START_TURN_MESSAGE = (
    "Position (FEN): rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1\n"
    "You play White. It is move 1.\n"
    "Your opponent's last move: none.\n"
    "Submit your move with the submit_move tool."
)


def trial(
    script: list[ScriptItem],
    *,
    variants: tuple[Variant, ...] = (ASKED,),
    tool_sets: tuple[str, ...] = ("bare",),
    positions: tuple[TrialPosition, ...] = (START,),
    spending_cap_usd: Decimal = Decimal(1),
) -> tuple[TrialRun, FakeModelClient]:
    model = FakeModelClient(script)
    run = asyncio.run(
        run_trial(
            model,
            McpToolServer(),
            (MODEL,),
            variants=variants,
            tool_sets=tool_sets,
            positions=positions,
            spending_cap_usd=spending_cap_usd,
        )
    )
    return run, model


def test_text_beside_the_move_is_its_explanation() -> None:
    run, model = trial([submit_move("e4", content="I take the centre.")])

    [turn] = run.turns
    assert (turn.model, turn.variant, turn.tool_set, turn.position) == (
        "gpt-4.1-mini",
        "S",
        "bare",
        START.name,
    )
    assert turn.move_san == "e4"
    assert turn.message_with_move == "I take the centre."
    assert model.requests[0].messages == (
        SystemMessage(f"{V2_SYSTEM_PROMPT}\n{SENTENCE}"),
        UserMessage(START_TURN_MESSAGE),
    )


def test_the_baseline_leaves_the_seeded_prompt_and_turn_message_unchanged() -> None:
    run, model = trial([submit_move("e4")], variants=(BASELINE,))

    [turn] = run.turns
    assert turn.message_with_move is None
    assert model.requests[0].messages == (
        SystemMessage(V2_SYSTEM_PROMPT),
        UserMessage(START_TURN_MESSAGE),
    )


def test_a_turn_sentence_ends_the_turn_message() -> None:
    _, model = trial([submit_move("e4")], variants=(Variant("T", turn_sentence=SENTENCE),))

    assert model.requests[0].messages == (
        SystemMessage(V2_SYSTEM_PROMPT),
        UserMessage(f"{START_TURN_MESSAGE}\n{SENTENCE}"),
    )


def test_under_the_text_protocol_the_words_before_the_block_are_the_explanation() -> None:
    block = '<tool_call>\n{"name": "submit_move", "arguments": {"move": "e4"}}\n'
    variant = Variant("text", system_sentence=SENTENCE, protocol=ToolCallProtocol.TEXT)

    run, model = trial([Reply(content=f"The centre matters.\n{block}")], variants=(variant,))

    [turn] = run.turns
    assert turn.move_san == "e4"
    assert turn.message_with_move == "The centre matters."
    assert model.requests[0].stop == STOP_SEQUENCES
    assert model.requests[0].functions == ()


def test_a_variant_can_send_its_own_reminder_after_a_reply_without_a_tool_call() -> None:
    variant = Variant("R", protocol=ToolCallProtocol.TEXT, reminder="Write a tool call block.")
    block = '<tool_call>\n{"name": "submit_move", "arguments": {"move": "e4"}}\n'

    _, model = trial([Reply(content="I like e4."), Reply(content=block)], variants=(variant,))

    assert model.requests[1].messages[-1] == UserMessage("Write a tool call block.")


def test_reasoning_with_the_move_is_counted_apart_from_an_explanation() -> None:
    run, _ = trial([submit_move("e4", reasoning_content="e4 opens lines.")])

    [turn] = run.turns
    assert turn.message_with_move is None
    assert turn.reasoning == "e4 opens lines."


def test_text_on_an_earlier_call_is_kept_apart_from_the_explanation() -> None:
    run, _ = trial(
        [
            Reply(
                content="Let me look at the legal moves first.",
                tool_calls=(tool_call("get_legal_moves", {}),),
            ),
            submit_move("e4", call_id="call_2"),
        ],
        tool_sets=("calculate",),
    )

    [turn] = run.turns
    assert turn.move_san == "e4"
    assert turn.message_with_move is None
    assert turn.other_messages == ("Let me look at the legal moves first.",)
    assert turn.model_calls == 2


def test_a_forfeited_turn_has_no_explanation_and_its_words_are_other_text() -> None:
    # Five illegal attempts reach the trial's limit of five, as in native-bare-v2: a Forfeit.
    run, _ = trial([submit_move("Ke2", call_id=f"c{i}", content="Bold.") for i in range(5)])

    [turn] = run.turns
    assert turn.outcome == TurnOutcome.FORFEIT
    assert turn.move_san is None
    assert turn.message_with_move is None
    assert turn.other_messages == ("Bold.",) * 5
    assert turn.failure == "illegal_move_limit"


def test_each_turn_is_priced_and_the_run_stops_at_the_spending_cap() -> None:
    # 1M input tokens of gpt-4.1-mini cost $0.40, so the first Turn alone passes a $0.30 cap.
    run, model = trial(
        [submit_move("e4", input_tokens=1_000_000, output_tokens=0)],
        variants=(BASELINE, ASKED),
        spending_cap_usd=Decimal("0.30"),
    )

    [turn] = run.turns
    assert turn.cost_usd == Decimal("0.40")
    assert run.stopped_at_cap
    assert len(model.requests) == 1


def test_the_table_counts_text_with_the_move_per_model_tool_set_and_variant() -> None:
    # Every model call: 10,000 input tokens of gpt-4.1-mini, $0.004.
    def call(move: str, call_id: str = "call_1", **reply: str) -> Reply:
        return submit_move(move, call_id, input_tokens=10_000, output_tokens=0, **reply)

    run, _ = trial(
        [
            # "none": a Move with 7 characters of text, then one with 11 and reasoning.
            call("e4", content="Centre."),
            call("d3", content="Solid pawn.", reasoning_content="Hm."),
            # "S": a Move without text, then five illegal attempts with words: a Forfeit.
            call("e4"),
            *(call("Ke3", call_id=f"c{i}", content="Hmm.") for i in range(5)),
        ],
        variants=(BASELINE, ASKED),
        positions=(START, ITALIAN),
    )

    assert results_table(run).splitlines() == [
        (
            "| Model | Tool set | Variant | Turns | Moves | Text with the Move "
            "| Median / max chars | Reasoning with the Move | Turns with text on other calls "
            "| ~ Cost USD |"
        ),
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
        "| gpt-4.1-mini | bare | none | 2 | 2 | 2 of 2 | 9 / 11 | 1 of 2 | 0 | 0.0080 |",
        "| gpt-4.1-mini | bare | S | 2 | 1 | 0 of 1 | - | 0 of 1 | 1 | 0.0240 |",
    ]


def test_repeats_play_each_turn_again_and_are_counted_in_one_row() -> None:
    model = FakeModelClient([submit_move("e4"), submit_move("d4", content="Space.")])
    run = asyncio.run(
        run_trial(
            model,
            McpToolServer(),
            (MODEL,),
            variants=(ASKED,),
            tool_sets=("bare",),
            positions=(START,),
            repeats=2,
            spending_cap_usd=Decimal(1),
        )
    )

    assert [turn.move_san for turn in run.turns] == ["e4", "d4"]
    assert "| gpt-4.1-mini | bare | S | 2 | 2 | 1 of 2 |" in results_table(run)


def test_a_turn_keeps_its_raw_responses_for_checking_by_hand() -> None:
    run, _ = trial([submit_move("e4")])

    [turn] = run.turns
    [raw] = turn.raw_responses
    assert '"submit_move"' in raw


def test_a_rejected_request_aborts_the_turn_and_its_reason_is_kept() -> None:
    rejected = ModelRequestRejected(
        "HTTP 400: tool schema not supported",
        status_code=400,
        raw_request="{}",
        raw_response='{"error": "bad tools"}',
    )
    run, _ = trial([rejected], tool_sets=("calculate",))

    [turn] = run.turns
    assert turn.outcome == TurnOutcome.ABORTED
    assert turn.failure == "HTTP 400: tool schema not supported"
    assert turn.raw_responses == ('{"error": "bad tools"}',)
