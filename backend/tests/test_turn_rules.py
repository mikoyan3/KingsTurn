"""The Turn rules, tested at the ``play_turn`` seam (ADR-0012, spec #90, ticket #95).

Each test plays one Turn with the scripted fake Model and the real in-process MCP tool server. No
PostgreSQL, no HTTP, no worker: the tests run in milliseconds. They assert only on the returned
``TurnRecord`` and on the messages the fake Model received, never on the Tools' internal state.

A Turn is a fresh conversation, so the position is passed in as a board. Tests that need several
Turns in a row feed each Turn's accepted move back into the board, as the Game runner does.
"""

import asyncio
import json
from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager
from dataclasses import replace
from decimal import Decimal
from types import MappingProxyType
from uuid import uuid4

import chess
import pytest
from mcp.server.mcpserver import MCPServer

from fakes import (
    FakeModelClient,
    Reply,
    rate_limited,
    submit_move,
    tool_call,
    unavailable_after,
)
from kingsturn.adapters.mcp.server import McpToolServer, Report, serve_submit_move
from kingsturn.application.agent_loop import play_turn
from kingsturn.application.ports.json_value import JsonObject
from kingsturn.application.ports.model_client import (
    FunctionDefinition,
    ModelRequestRejected,
    ProviderUnavailable,
    SystemMessage,
    ToolResultMessage,
    TransientFailure,
    UserMessage,
)
from kingsturn.application.ports.tools import ServerRefusal, ToolServer, ToolSession, TurnTools
from kingsturn.application.tool_call_outcome import (
    MalformedToolCall,
    ToolCallOutcome,
    ValidToolCall,
)
from kingsturn.application.turn_tools import run_tool_call
from kingsturn.domain.chess_rules import IllegalMoveKind
from kingsturn.domain.harness import Agent, HarnessVersion, ToolCallProtocol, TurnBudget
from kingsturn.domain.pricing import ModelPrice, PriceTable
from kingsturn.domain.tools import TOOL_PRESETS
from kingsturn.domain.turns import (
    ForfeitReason,
    InfrastructureEvent,
    InfrastructureEventKind,
    ToolCallRecord,
    ToolCallValidity,
    TurnOutcome,
    TurnRecord,
)

SYSTEM_PROMPT = "You are a chess player."
TURN_MESSAGE = "Submit your move with the submit_move tool."
REMINDER = "You did not call a tool. Submit your move by calling the submit_move tool."
ILLEGAL_E5 = "Illegal move: e5 is not a legal move in this position."


def make_agent(tool_set: str = "bare", **budget: int) -> Agent:
    """An Agent built in the test: a Model and a Harness version with the given Turn budget."""
    harness = HarnessVersion(
        id=uuid4(),
        name="test-harness",
        system_prompt=SYSTEM_PROMPT,
        turn_message_template="{fen}",
        no_tool_call_reminder=REMINDER,
        tool_set=tool_set,
        tools=TOOL_PRESETS[tool_set],
        tool_call_protocol=ToolCallProtocol.NATIVE,
        temperature=1.0,
        reasoning_effort=None,
        turn_budget=TurnBudget(**budget),
    )
    return Agent(id=uuid4(), name="test-agent", model="gpt-4.1-mini", harness=harness)


def play(
    model: FakeModelClient,
    board: chess.Board | None = None,
    agent: Agent | None = None,
    tool_server: ToolServer | None = None,
) -> TurnRecord:
    """Play one Turn of ``agent`` (default: a Harness with the standard budget) in ``board``."""
    return asyncio.run(
        play_turn(
            agent or make_agent(),
            board or chess.Board(),
            TURN_MESSAGE,
            model,
            tool_server or McpToolServer(),
        )
    )


def position_after(*sans: str) -> chess.Board:
    board = chess.Board()
    for san in sans:
        board.push_san(san)
    return board


# --- a legal move ------------------------------------------------------------------------------


def test_a_legal_move_ends_the_turn_with_its_move_and_one_valid_tool_call() -> None:
    model = FakeModelClient([submit_move("e4")])

    turn = play(model)

    assert turn.outcome == TurnOutcome.MOVE
    assert (turn.move_uci, turn.move_san) == ("e2e4", "e4")
    assert turn.forfeit_reason is None
    assert (turn.color, turn.ply, turn.turn_message) == ("white", 1, TURN_MESSAGE)
    assert turn.tool_calls == [
        ToolCallRecord(
            sequence=1,
            model_call_sequence=1,
            call_id="call_1",
            name="submit_move",
            arguments='{"move": "e4"}',
            result="Move accepted: e4.",
            validity=ToolCallValidity.VALID,
            illegal_move_kind=None,
            notation_mismatch=False,
        )
    ]


def test_the_model_is_offered_submit_move_with_the_system_prompt_and_turn_message() -> None:
    model = FakeModelClient([submit_move("e4")])

    play(model)

    request = model.requests[0]
    assert [f.name for f in request.functions] == ["submit_move"]
    assert request.messages == (SystemMessage(SYSTEM_PROMPT), UserMessage(TURN_MESSAGE))


# --- illegal move attempts ---------------------------------------------------------------------


def test_an_illegal_move_is_explained_to_the_model_and_the_turn_continues() -> None:
    model = FakeModelClient([submit_move("e5"), submit_move("e4")])

    turn = play(model)

    assert turn.outcome == TurnOutcome.MOVE
    assert turn.move_san == "e4"
    illegal, valid = turn.tool_calls
    assert illegal.validity == ToolCallValidity.ILLEGAL_MOVE
    assert illegal.result == ILLEGAL_E5
    assert illegal.illegal_move_kind == IllegalMoveKind.PIECE_CANNOT_MOVE_THERE
    assert illegal.notation_mismatch is None
    assert valid.validity == ToolCallValidity.VALID
    assert model.requests[1].messages[-1] == ToolResultMessage(call_id="call_1", content=ILLEGAL_E5)


def test_every_rejected_move_names_its_illegal_move_kind_and_an_accepted_move_names_none() -> None:
    agent = make_agent(max_illegal_move_attempts=5)
    board = chess.Board()
    scripts = [
        ["hello", "a3a4", "e5", "Ra3", "f3"],  # white: four illegal attempts, then a legal move
        ["e5"],  # black
        ["f3", "g4"],  # white: a move already played in this Game, then a legal move
        ["Qh4#"],  # black
    ]

    kinds = []
    for moves in scripts:
        turn = play(FakeModelClient(submit_move(move) for move in moves), board, agent)
        kinds.append([call.illegal_move_kind for call in turn.tool_calls])
        assert turn.move_uci is not None
        board.push_uci(turn.move_uci)

    assert kinds == [
        [
            IllegalMoveKind.UNREADABLE,
            IllegalMoveKind.NO_OWN_PIECE,
            IllegalMoveKind.PIECE_CANNOT_MOVE_THERE,
            IllegalMoveKind.PATH_BLOCKED,
            None,
        ],
        [None],
        [IllegalMoveKind.ALREADY_PLAYED, None],
        [None],
    ]
    assert board.is_checkmate()


def test_three_illegal_move_attempts_forfeit_the_turn_with_the_illegal_move_limit() -> None:
    model = FakeModelClient([submit_move("e5"), submit_move("Ke2"), submit_move("castle")])

    turn = play(model)

    assert turn.outcome == TurnOutcome.FORFEIT
    assert turn.forfeit_reason == ForfeitReason.ILLEGAL_MOVE_LIMIT
    assert turn.illegal_move_attempts == 3
    assert (turn.move_uci, turn.move_san) == (None, None)
    assert len(turn.model_calls) == 3
    assert model.remaining == 0


def test_under_a_budget_of_five_the_fourth_illegal_move_attempt_does_not_forfeit() -> None:
    model = FakeModelClient(
        [
            submit_move("e5"),
            submit_move("Ke2"),
            submit_move("castle"),
            submit_move("Kd2"),
            submit_move("f3"),
        ]
    )

    turn = play(model, agent=make_agent(max_illegal_move_attempts=5))

    assert turn.outcome == TurnOutcome.MOVE
    assert turn.move_san == "f3"
    assert turn.illegal_move_attempts == 4


def test_under_a_budget_of_five_the_fifth_illegal_move_attempt_forfeits() -> None:
    model = FakeModelClient(
        [
            submit_move("e5"),
            submit_move("Ke2"),
            submit_move("castle"),
            submit_move("Kd2"),
            submit_move("Qd4"),
        ]
    )

    turn = play(model, agent=make_agent(max_illegal_move_attempts=5))

    assert turn.outcome == TurnOutcome.FORFEIT
    assert turn.forfeit_reason == ForfeitReason.ILLEGAL_MOVE_LIMIT
    assert turn.illegal_move_attempts == 5
    assert turn.move_uci is None


def test_a_harness_version_built_in_the_test_sets_the_turn_budget_for_its_agent() -> None:
    # ADR-0006: a changed Harness is a new Agent, never an edited row; the Turn follows the Agent.
    model = FakeModelClient([submit_move("e5")])

    turn = play(model, agent=make_agent(max_illegal_move_attempts=1))

    assert turn.outcome == TurnOutcome.FORFEIT
    assert turn.forfeit_reason == ForfeitReason.ILLEGAL_MOVE_LIMIT


# --- the model-call limit ----------------------------------------------------------------------


def test_exceeding_the_model_call_limit_forfeits_the_turn() -> None:
    model = FakeModelClient(Reply(content="Hmm.") for _ in range(15))

    turn = play(model)

    assert turn.outcome == TurnOutcome.FORFEIT
    assert turn.forfeit_reason == ForfeitReason.MODEL_CALL_LIMIT
    assert len(turn.model_calls) == 15
    assert len(model.requests) == 15
    assert model.remaining == 0


# --- malformed tool calls ----------------------------------------------------------------------


def test_malformed_tool_calls_are_recorded_with_their_reasons_and_three_forfeit() -> None:
    model = FakeModelClient(
        [
            Reply(tool_calls=(tool_call("get_board", {}),)),
            Reply(tool_calls=(tool_call("submit_move", "e4 please"),)),
            Reply(tool_calls=(tool_call("submit_move", {"square": "e4"}),)),
        ]
    )

    turn = play(model)

    assert turn.outcome == TurnOutcome.FORFEIT
    assert turn.forfeit_reason == ForfeitReason.MALFORMED_TOOL_CALL_LIMIT
    assert turn.malformed_tool_calls == 3
    assert {call.validity for call in turn.tool_calls} == {ToolCallValidity.MALFORMED}
    assert [call.illegal_move_kind for call in turn.tool_calls] == [None, None, None]
    unknown, not_json, refused = (call.result for call in turn.tool_calls)
    assert unknown == (
        "Malformed tool call: there is no tool named get_board. Available tools: submit_move."
    )
    assert not_json == "Malformed tool call: the arguments are not a JSON object."
    assert refused.startswith("Malformed tool call: ")


class ScriptedSession:
    """A ToolSession offering submit_move; every call it receives gets the same scripted reply."""

    def __init__(self, reply: ToolCallOutcome | ServerRefusal) -> None:
        self._reply = reply
        self.calls: list[str] = []

    @property
    def functions(self) -> tuple[FunctionDefinition, ...]:
        return (FunctionDefinition(name="submit_move", description="", parameters={}),)

    async def call(self, name: str, arguments: JsonObject) -> ToolCallOutcome | ServerRefusal:
        self.calls.append(name)
        return self._reply


def classify(session: ToolSession, name: str, raw_arguments: str) -> ToolCallOutcome:
    return asyncio.run(run_tool_call(session, name, raw_arguments))


def test_a_call_to_an_unknown_tool_is_malformed_names_the_tools_offered_and_runs_nothing() -> None:
    session = ScriptedSession(ValidToolCall("never"))

    outcome = classify(session, "get_board", "{}")

    reason = "there is no tool named get_board. Available tools: submit_move."
    assert outcome == MalformedToolCall(result=f"Malformed tool call: {reason}", reason=reason)
    assert session.calls == []


@pytest.mark.parametrize("raw_arguments", ["e4 please", "[1, 2]", '"e4"'])
def test_arguments_that_are_not_a_json_object_are_malformed_and_nothing_runs(
    raw_arguments: str,
) -> None:
    session = ScriptedSession(ValidToolCall("never"))

    outcome = classify(session, "submit_move", raw_arguments)

    reason = "the arguments are not a JSON object."
    assert outcome == MalformedToolCall(result=f"Malformed tool call: {reason}", reason=reason)
    assert session.calls == []


def test_a_call_the_server_refuses_is_malformed_and_keeps_the_servers_text() -> None:
    session = ScriptedSession(ServerRefusal(content="Missing required argument 'move'"))

    outcome = classify(session, "submit_move", "{}")

    assert outcome == MalformedToolCall(
        result="Malformed tool call: Missing required argument 'move'",
        reason="Missing required argument 'move'",
    )


def test_the_outcome_of_a_tool_that_ran_passes_through_unchanged() -> None:
    outcome = ValidToolCall("Probed: hi")

    assert classify(ScriptedSession(outcome), "submit_move", '{"move": "e4"}') == outcome


# --- skipped tool calls ------------------------------------------------------------------------


def test_a_second_submit_move_in_the_same_reply_is_skipped_and_plays_no_second_move() -> None:
    both = Reply(
        tool_calls=(
            tool_call("submit_move", {"move": "f3"}, "call_a"),
            tool_call("submit_move", {"move": "e4"}, "call_b"),
        )
    )
    model = FakeModelClient([both])

    turn = play(model)

    assert (turn.outcome, turn.move_san) == (TurnOutcome.MOVE, "f3")
    assert turn.move_uci == "f2f3"
    valid, skipped = turn.tool_calls
    assert valid.validity == ToolCallValidity.VALID
    assert skipped == ToolCallRecord(
        sequence=2,
        model_call_sequence=1,
        call_id="call_b",
        name="submit_move",
        arguments='{"move": "e4"}',
        result="Not run: the Turn had already ended.",
        validity=ToolCallValidity.SKIPPED,
    )


# --- notation mismatches -----------------------------------------------------------------------


@pytest.mark.parametrize(("move", "mismatch"), [("Qxh4#", True), ("Qh4#", False)])
def test_an_accepted_move_records_whether_its_san_signs_contradict_the_board(
    move: str, mismatch: bool
) -> None:
    board = position_after("f3", "e5", "g4")  # black to move: Qh4 is a mate, h4 is empty

    turn = play(FakeModelClient([submit_move(move)]), board)

    assert (turn.outcome, turn.move_san) == (TurnOutcome.MOVE, "Qh4#")
    [call] = turn.tool_calls
    assert call.validity == ToolCallValidity.VALID
    assert call.notation_mismatch is mismatch


# --- tools that are not submit_move ------------------------------------------------------------


def serve_probe(server: MCPServer, _: TurnTools, report: Report) -> None:
    """A test-only Tool that is not a move."""

    @server.tool(name="probe", description="A test-only Tool that is not a move.")
    def probe(text: str) -> str:
        return report(ValidToolCall(f"Probed: {text}"))


def test_a_tool_other_than_submit_move_is_valid_and_never_an_illegal_move_attempt() -> None:
    model = FakeModelClient(
        [
            submit_move("e5"),
            Reply(tool_calls=(tool_call("probe", {"text": "hi"}, "call_probe"),)),
            submit_move("e4", "call_move"),
        ]
    )
    server = McpToolServer({"submit_move": serve_submit_move, "probe": serve_probe})
    bare = make_agent()
    prober = replace(bare, harness=replace(bare.harness, tools=("submit_move", "probe")))

    turn = play(model, agent=prober, tool_server=server)

    assert (turn.outcome, turn.move_san) == (TurnOutcome.MOVE, "e4")
    illegal, probe, valid = turn.tool_calls
    assert illegal.validity == ToolCallValidity.ILLEGAL_MOVE
    assert probe.validity == ToolCallValidity.VALID
    assert probe.illegal_move_kind is None
    assert probe.notation_mismatch is None
    assert (probe.name, probe.result) == ("probe", "Probed: hi")
    assert valid.validity == ToolCallValidity.VALID
    assert turn.illegal_move_attempts == 1


# --- replies without a tool call ---------------------------------------------------------------


def test_a_text_reply_without_a_tool_call_is_sent_back_and_the_reminder_follows_it() -> None:
    model = FakeModelClient([Reply(content="I like f3."), submit_move("f3")])

    turn = play(model)

    assert turn.outcome == TurnOutcome.MOVE
    assert len(turn.model_calls) == 2
    assert [type(m).__name__ for m in model.requests[1].messages] == [
        "SystemMessage",
        "UserMessage",
        "AssistantMessage",
        "UserMessage",
    ]
    assert model.requests[1].messages[-1] == UserMessage(REMINDER)


def test_an_empty_truncated_reply_is_not_sent_back_and_the_turn_plays_on() -> None:
    # A reasoning Model spends its whole output budget thinking: no content, no tool call (#55).
    truncated = Reply(content=None, reasoning_content="Let me think…", output_tokens=8000)
    model = FakeModelClient([truncated, submit_move("f3")])

    turn = play(model)

    assert turn.outcome == TurnOutcome.MOVE
    assert len(turn.model_calls) == 2
    assert [type(m).__name__ for m in model.requests[1].messages] == [
        "SystemMessage",
        "UserMessage",
        "UserMessage",
    ]
    assert model.requests[1].messages[-1] == UserMessage(REMINDER)


# --- pricing -----------------------------------------------------------------------------------

# A Price table built in the test: 2.00 USD per 1M input tokens and 8.00 per 1M output tokens for
# the Model of ``make_agent``. Its version is not the production one, so a test can tell them apart.
TEST_PRICE_TABLE = PriceTable(
    version="test-v1",
    verified=False,
    prices=MappingProxyType({"gpt-4.1-mini": ModelPrice(Decimal("2.00"), Decimal("8.00"))}),
)


def test_a_model_call_is_priced_with_the_price_table_given_to_play_turn() -> None:
    # 1000 input tokens at 2.00 per 1M is 0.002; 500 output tokens at 8.00 per 1M is 0.004.
    model = FakeModelClient([submit_move("e4", input_tokens=1000, output_tokens=500)])

    turn = asyncio.run(
        play_turn(
            make_agent(),
            chess.Board(),
            TURN_MESSAGE,
            model,
            McpToolServer(),
            price_table=TEST_PRICE_TABLE,
        )
    )

    [call] = turn.model_calls
    assert call.cost_usd == Decimal("0.006")
    assert call.price_table_version == "test-v1"


def test_a_model_the_price_table_does_not_price_is_recorded_with_neither_cost_nor_version() -> None:
    table = PriceTable(
        version="test-v2",
        verified=False,
        prices=MappingProxyType({"some-other-model": ModelPrice(Decimal("1"), Decimal("1"))}),
    )
    model = FakeModelClient([submit_move("e4")])

    turn = asyncio.run(
        play_turn(
            make_agent(),
            chess.Board(),
            TURN_MESSAGE,
            model,
            McpToolServer(),
            price_table=table,
        )
    )

    assert turn.outcome == TurnOutcome.MOVE
    [call] = turn.model_calls
    assert (call.cost_usd, call.price_table_version) == (None, None)


# --- infrastructure events ---------------------------------------------------------------------


def test_a_retried_rate_limit_is_not_charged_and_is_stored_as_an_event() -> None:
    model = FakeModelClient([submit_move("f3", transient_failures=(rate_limited(7),))])

    turn = play(model)

    assert turn.outcome == TurnOutcome.MOVE
    assert len(turn.model_calls) == 1
    assert turn.model_calls[0].retries == 1
    assert turn.input_tokens == 100  # the successful call only
    assert turn.infrastructure_events == [
        InfrastructureEvent(
            kind=InfrastructureEventKind.TRANSIENT_FAILURE,
            message="HTTP 429: rate limited",
            model_call_sequence=1,
            status_code=429,
            retry_after_seconds=7,
            latency_ms=3,
            raw_response='{"error": {"code": "429"}}',
        )
    ]


def test_a_provider_that_stays_unavailable_aborts_the_turn_without_a_move_or_a_forfeit() -> None:
    model = FakeModelClient([ProviderUnavailable("HTTP 503", status_code=503, raw_request="{}")])

    turn = play(model)

    assert turn.outcome == TurnOutcome.ABORTED
    assert (turn.move_uci, turn.forfeit_reason) == (None, None)
    assert turn.model_calls == []
    assert turn.tool_calls == []
    assert turn.infrastructure_events == [
        InfrastructureEvent(
            kind=InfrastructureEventKind.PROVIDER_UNAVAILABLE,
            message="HTTP 503",
            status_code=503,
            raw_request="{}",
        )
    ]
    assert len(model.requests) == 1


def test_an_aborted_turn_keeps_every_transient_failure_before_the_final_one() -> None:
    earlier_rate_limit = rate_limited(7)
    earlier_busy = TransientFailure(
        message="HTTP 503: busy",
        status_code=503,
        retry_after_seconds=None,
        latency_ms=900,
        raw_response='{"error": {"code": "503"}}',
        possibly_billed=True,
    )
    model = FakeModelClient(
        [
            unavailable_after(
                (earlier_rate_limit, earlier_busy),
                "HTTP 503: still busy",
                status_code=503,
                latency_ms=120,
            )
        ]
    )

    turn = play(model)

    assert turn.outcome == TurnOutcome.ABORTED
    assert turn.model_calls == []
    assert turn.infrastructure_events == [
        InfrastructureEvent(
            kind=InfrastructureEventKind.TRANSIENT_FAILURE,
            message="HTTP 429: rate limited",
            model_call_sequence=1,
            status_code=429,
            retry_after_seconds=7,
            latency_ms=3,
            raw_response='{"error": {"code": "429"}}',
        ),
        InfrastructureEvent(
            kind=InfrastructureEventKind.TRANSIENT_FAILURE,
            message="HTTP 503: busy",
            model_call_sequence=1,
            status_code=503,
            latency_ms=900,
            possibly_billed=True,
            raw_response='{"error": {"code": "503"}}',
        ),
        InfrastructureEvent(
            kind=InfrastructureEventKind.PROVIDER_UNAVAILABLE,
            message="HTTP 503: still busy",
            status_code=503,
            latency_ms=120,
        ),
    ]


def test_an_infrastructure_event_kind_on_a_turn_is_a_member_of_the_enumeration() -> None:
    model = FakeModelClient([ProviderUnavailable("HTTP 503", status_code=503)])

    [event] = play(model).infrastructure_events

    assert isinstance(event.kind, InfrastructureEventKind)
    assert event.kind == InfrastructureEventKind.PROVIDER_UNAVAILABLE


def test_a_rejected_request_aborts_the_turn_and_keeps_the_raw_exchange() -> None:
    rejected = ModelRequestRejected(
        "HTTP 400: unsupported parameter",
        status_code=400,
        raw_request='{"temperature": 1.0}',
        raw_response='{"error": "unsupported"}',
    )

    turn = play(FakeModelClient([rejected]))

    assert turn.outcome == TurnOutcome.ABORTED
    assert turn.model_calls == []
    assert turn.infrastructure_events == [
        InfrastructureEvent(
            kind=InfrastructureEventKind.REQUEST_REJECTED,
            message="HTTP 400: unsupported parameter",
            status_code=400,
            raw_request='{"temperature": 1.0}',
            raw_response='{"error": "unsupported"}',
        )
    ]


def test_an_unexpected_error_from_the_model_client_aborts_the_turn_as_an_internal_error() -> None:
    turn = play(FakeModelClient([RuntimeError("boom")]))

    assert turn.outcome == TurnOutcome.ABORTED
    assert turn.model_calls == []
    assert turn.infrastructure_events == [
        InfrastructureEvent(
            kind=InfrastructureEventKind.INTERNAL_ERROR, message="RuntimeError: boom"
        )
    ]


def test_an_internal_error_mid_turn_keeps_the_trace_so_far() -> None:
    model = FakeModelClient([Reply(content="Let me think."), RuntimeError("boom")])

    turn = play(model)

    assert turn.outcome == TurnOutcome.ABORTED
    assert len(turn.model_calls) == 1
    assert json.loads(turn.model_calls[0].raw_response)["choices"][0]["message"]["content"] == (
        "Let me think."
    )
    assert [event.kind for event in turn.infrastructure_events] == ["internal_error"]


def test_a_long_internal_error_message_is_stored_bounded() -> None:
    turn = play(FakeModelClient([RuntimeError("x" * 5000)]))

    [event] = turn.infrastructure_events
    assert event.message == (
        "RuntimeError: " + "x" * 500 + " … [truncated: 5000 characters in all]"
    )


class FailingCloseToolServer:
    """Serves the real Tools, but every session raises when it closes (#58)."""

    def __init__(self) -> None:
        self._inner = McpToolServer()

    @property
    def tool_names(self) -> tuple[str, ...]:
        return self._inner.tool_names

    @asynccontextmanager
    async def open(self, tools: TurnTools, names: Sequence[str]) -> AsyncIterator[ToolSession]:
        async with self._inner.open(tools, names) as session:
            yield session
        raise RuntimeError("session close failed")


def test_a_session_close_error_after_an_accepted_move_keeps_the_move() -> None:
    turn = play(FakeModelClient([submit_move("e4")]), tool_server=FailingCloseToolServer())

    assert turn.outcome == TurnOutcome.MOVE
    assert (turn.move_uci, turn.move_san) == ("e2e4", "e4")
    assert turn.infrastructure_events == [
        InfrastructureEvent(
            kind=InfrastructureEventKind.INTERNAL_ERROR,
            message="RuntimeError: session close failed",
        )
    ]


def test_the_bare_tool_set_offers_the_function_definitions_pinned_in_the_experiments_log() -> None:
    # The Tool descriptions and schemas are part of the Tool set version
    # (docs/thesis/experiments.md). This pins them byte for byte, so a refactor of the Tools
    # cannot change what the Model is offered.
    model = FakeModelClient([submit_move("e4")])

    play(model)

    offered = [
        {"name": f.name, "description": f.description, "parameters": dict(f.parameters)}
        for f in model.requests[0].functions
    ]
    assert json.dumps(offered) == (
        '[{"name": "submit_move", "description": "Submit your chess move in SAN (e.g. Nf3) or '
        "UCI (e.g. g1f3). A legal move ends your turn; an illegal one is explained and you may "
        'try again.", "parameters": {"type": "object", "properties": {"move": {"description": '
        '"The move in SAN or UCI.", "type": "string"}}, "required": ["move"]}}]'
    )


def test_a_turn_message_is_sent_as_the_user_message_of_every_model_call() -> None:
    model = FakeModelClient([Reply(content="Hmm."), submit_move("e4")])

    play(model)

    assert [request.messages[1] for request in model.requests] == [UserMessage(TURN_MESSAGE)] * 2
    assert isinstance(model.requests[0].messages[0], SystemMessage)
