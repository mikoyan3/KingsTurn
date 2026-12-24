"""The model-access check's ``text`` probe, tested at the ``check_model`` seam (#139).

The scripted fake Model answers the check's three calls in order: plain reply, native tool call,
``text`` probe. The real check is run by hand only, because it spends tokens.
"""

import asyncio
import json
from decimal import Decimal
from pathlib import Path

from fakes import FakeModelClient, Reply, ScriptItem, submit_move, tool_call_block
from kingsturn.adapters.providers.check import (
    SUBMIT_MOVE_FUNCTION,
    CheckResult,
    check_model,
    results_table,
)
from kingsturn.application.ports.model_client import (
    MalformedResponse,
    ModelClientNotConfigured,
    ModelRequestRejected,
    ProviderUnavailable,
    SystemMessage,
    UserMessage,
)
from kingsturn.application.text_protocol import STOP_SEQUENCES, text_system_prompt
from kingsturn.domain.harness import ToolCallProtocol
from kingsturn.domain.lineup import LineupModel

MODEL = LineupModel(
    "gpt-4.1-mini",
    "GPT-4.1 mini",
    "GPT",
    "OpenAI",
    (ToolCallProtocol.TEXT,),
    None,
    reasoning=False,
)
READY = Reply(content="ready")
NATIVE_CALL = submit_move("e4")
BLOCK = tool_call_block("submit_move", '{"move": "e4"}')


def check(model: FakeModelClient, record: Path | None = None) -> CheckResult:
    return asyncio.run(check_model(model, MODEL, record))


def check_text(text_probe: ScriptItem, record: Path | None = None) -> CheckResult:
    """The check of a Model that passes the first two probes, answers ``text_probe`` and accepts
    two native Tools."""
    return check(FakeModelClient([READY, NATIVE_CALL, text_probe, NATIVE_CALL]), record)


def check_two_tools(probe: ScriptItem, record: Path | None = None) -> CheckResult:
    """The check of a Model that passes the first three probes and answers the two-Tool probe."""
    return check(FakeModelClient([READY, NATIVE_CALL, Reply(content=BLOCK), probe]), record)


def test_the_text_probe_is_shaped_like_a_text_turn() -> None:
    model = FakeModelClient([READY, NATIVE_CALL, Reply(content=BLOCK), NATIVE_CALL])

    check(model)

    assert len(model.requests) == 4
    probe = model.requests[2]
    assert probe.model == "gpt-4.1-mini"
    assert probe.functions == ()
    assert probe.stop == STOP_SEQUENCES
    assert probe.messages == (
        SystemMessage(
            text_system_prompt("You are playing a game of chess.", [SUBMIT_MOVE_FUNCTION])
        ),
        UserMessage(
            "Position (FEN): rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1\n"
            "You play White. It is move 1.\n"
            "Submit your move with the submit_move tool."
        ),
    )


def test_a_well_formed_block_is_reported_with_its_call() -> None:
    result = check_text(Reply(content=BLOCK))

    assert result.text_protocol == 'accepted, well-formed block: submit_move({"move": "e4"})'


def test_a_reply_without_a_block_is_accepted_but_has_no_tool_call() -> None:
    result = check_text(Reply(content="I play e4."))

    assert result.text_protocol == "accepted, no block (finish reason: stop)"


def test_a_malformed_block_is_told_apart_from_a_well_formed_one() -> None:
    result = check_text(Reply(content="<tool_call>\nsubmit_move(e4)\n"))

    assert (
        result.text_protocol == "accepted, malformed block: the tool call block is not valid JSON."
    )


def test_a_block_cut_off_at_the_token_limit_is_no_block_as_in_a_turn() -> None:
    result = check_text(Reply(content=BLOCK, finish_reason="length"))

    assert result.text_protocol == "accepted, no block (finish reason: length)"


# About the longest message the Foundry adapter gives a rejection (200 characters of the body), with
# the reason at its end.
STOP_REJECTED = (
    'HTTP 400: {"error": {"code": "unsupported_parameter", "type": "invalid_request_error", '
    '"param": "stop", "status": 400, "innererror": null, "message": '
    "\"Unsupported parameter: 'stop' is not supported with this \""
)


def rejected(message: str = STOP_REJECTED) -> ModelRequestRejected:
    return ModelRequestRejected(
        message, status_code=400, raw_request="{}", raw_response='{"error": {"param": "stop"}}'
    )


def test_a_rejected_text_probe_is_reported_with_the_providers_whole_message() -> None:
    result = check_text(rejected())

    assert result.text_protocol == f"rejected ({STOP_REJECTED})"


def test_the_raw_rejection_of_a_text_probe_is_saved(tmp_path: Path) -> None:
    check_text(rejected(), record=tmp_path)

    saved = (tmp_path / "gpt-4.1-mini-text-rejected.json").read_text(encoding="utf-8")
    assert json.loads(saved) == {"error": {"param": "stop"}}


def test_an_unavailable_provider_is_not_reported_as_a_rejected_text_probe() -> None:
    result = check_text(ProviderUnavailable("HTTP 503: try again later", status_code=503))

    assert result.text_protocol == "provider unavailable (HTTP 503: try again later)"


def test_the_tokens_and_cost_of_the_text_probe_are_counted() -> None:
    model = FakeModelClient(
        [
            Reply(content="ready", input_tokens=0, output_tokens=0),
            submit_move("e4", input_tokens=0, output_tokens=0),
            Reply(content=BLOCK, input_tokens=1000, output_tokens=500, reasoning_tokens=40),
            submit_move("e4", input_tokens=0, output_tokens=0),
        ]
    )

    result = check(model)

    assert (result.input_tokens, result.output_tokens, result.reasoning_tokens) == (1000, 500, 40)
    # Price table v1, gpt-4.1-mini: 1000 x $0.40/1M + 500 x $1.60/1M.
    assert result.cost_usd == Decimal("0.0012")


def test_the_raw_response_of_an_accepted_text_probe_is_saved(tmp_path: Path) -> None:
    check_text(Reply(content=BLOCK), record=tmp_path)

    saved = (tmp_path / "gpt-4.1-mini-text.json").read_text(encoding="utf-8")
    assert json.loads(saved)["choices"][0]["message"]["content"] == BLOCK


def test_a_very_long_provider_message_is_cut_to_keep_the_table_readable() -> None:
    result = check_text(rejected("HTTP 400: " + "x" * 5000))

    assert result.text_protocol.startswith("rejected (HTTP 400: xxx")
    assert len(result.text_protocol) == 240


def test_the_printed_table_shows_the_text_result_of_each_model() -> None:
    table = results_table([check_text(Reply(content=BLOCK))])

    assert table.splitlines() == [
        (
            "| Deployment | Reachable | Native tool call | Two native Tools | `text` protocol "
            "| Tokens in / out (reasoning) | ~ Cost USD |"
        ),
        "| --- | --- | --- | --- | --- | --- | --- |",
        (
            '| gpt-4.1-mini | yes | yes: submit_move({"move": "e4"}) | accepted '
            '| accepted, well-formed block: submit_move({"move": "e4"}) | 400 / 80 (0) | 0.0003 |'
        ),
    ]


UNSUPPORTED_TOOL_USE = (
    'HTTP 400: {"error":{"code":"UnsupportedToolUse","message":"Request included unsupported '
    'tool use. This model does not support more than one tool call at this time."}}'
)


def test_the_two_tool_probe_offers_a_second_tool_under_native() -> None:
    model = FakeModelClient([READY, NATIVE_CALL, Reply(content=BLOCK), NATIVE_CALL])

    check(model)

    probe = model.requests[3]
    assert [function.name for function in probe.functions] == ["submit_move", "get_legal_moves"]
    assert probe.stop == ()


def test_an_accepted_two_tool_probe_is_reported() -> None:
    result = check_two_tools(NATIVE_CALL)

    assert result.native_two_tools == "accepted"


def test_a_model_limited_to_one_native_tool_is_reported_with_the_providers_message() -> None:
    result = check_two_tools(rejected(UNSUPPORTED_TOOL_USE))

    assert result.native_two_tools == f"rejected ({UNSUPPORTED_TOOL_USE})"


def test_the_raw_rejection_of_a_two_tool_probe_is_saved(tmp_path: Path) -> None:
    check_two_tools(rejected(UNSUPPORTED_TOOL_USE), record=tmp_path)

    saved = (tmp_path / "gpt-4.1-mini-two-tools-rejected.json").read_text(encoding="utf-8")
    assert json.loads(saved) == {"error": {"param": "stop"}}


def test_a_model_without_native_tool_calls_gets_no_two_tool_probe() -> None:
    model = FakeModelClient([READY, rejected("HTTP 400: no tools"), Reply(content=BLOCK)])

    result = check(model)

    assert len(model.requests) == 3
    assert result.native_two_tools == "-"


def test_line_breaks_and_pipes_in_a_provider_message_do_not_break_the_table() -> None:
    table = results_table([check_text(rejected('HTTP 400: {\r\n  "message": "use a|b"\n}'))])

    [_, _, row] = table.splitlines()
    assert r'| rejected (HTTP 400: { "message": "use a\|b" }) |' in row


def test_a_model_that_rejects_native_tools_is_still_checked_on_text() -> None:
    result = check(FakeModelClient([READY, rejected("HTTP 400: no tools"), Reply(content=BLOCK)]))

    assert result.native_tool_call == "rejected (HTTP 400)"
    assert result.text_protocol == 'accepted, well-formed block: submit_move({"move": "e4"})'


def test_an_unreachable_model_gets_no_text_probe() -> None:
    model = FakeModelClient([ProviderUnavailable("HTTP 503", status_code=503)])

    result = check(model)

    assert len(model.requests) == 1
    assert (result.reachable, result.text_protocol) == ("no (HTTP 503)", "-")


def test_an_unreadable_reply_to_the_text_probe_is_not_reported_as_a_rejection(
    tmp_path: Path,
) -> None:
    unreadable = MalformedResponse(
        "HTTP 200 with a body that is not a chat completion",
        status_code=200,
        raw_request="{}",
        raw_response='{"choices": []}',
    )

    result = check_text(unreadable, record=tmp_path)

    assert result.text_protocol == (
        "unreadable reply (HTTP 200 with a body that is not a chat completion)"
    )
    assert [path.name for path in tmp_path.glob("*text*")] == ["gpt-4.1-mini-text-unreadable.json"]


def test_lost_access_during_the_text_probe_keeps_the_earlier_results() -> None:
    result = check_text(ModelClientNotConfigured("HTTP 403: no role", status_code=403))

    assert result.native_tool_call == 'yes: submit_move({"move": "e4"})'
    assert result.text_protocol == "no access (HTTP 403: no role)"


def test_lost_access_during_the_native_probe_does_not_end_the_check() -> None:
    no_access = ModelClientNotConfigured("HTTP 403: no role", status_code=403)

    result = check(FakeModelClient([READY, no_access, Reply(content=BLOCK)]))

    assert result.native_tool_call == "no access (HTTP 403: no role)"
    assert result.text_protocol == 'accepted, well-formed block: submit_move({"move": "e4"})'
