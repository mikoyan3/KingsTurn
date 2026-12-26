"""What a failure of the Provider or of KingsTurn leaves on a Turn, at the ``play_turn`` seam
(ADR-0010, ADR-0016).

As in ``test_turn_rules.py``: the scripted fake Model, the real in-process MCP tool server, and
assertions only on the returned ``TurnRecord`` and on the requests the fake Model received.
"""

import json
from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager

from mcp.server.mcpserver import MCPServer

from fakes import (
    FakeModelClient,
    Reply,
    rate_limited,
    submit_move,
    unavailable_after,
)
from kingsturn.adapters.mcp.server import McpToolServer, Report
from kingsturn.application.ports.model_client import (
    ModelRequestRejected,
    ProviderUnavailable,
    TransientFailure,
)
from kingsturn.application.ports.tools import ToolSession, TurnTools
from kingsturn.domain.turns import (
    ForfeitReason,
    InfrastructureEvent,
    InfrastructureEventKind,
    TurnOutcome,
)
from tool_turns import play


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


def serve_crashing_submit_move(server: MCPServer, _: TurnTools, __: Report) -> None:
    @server.tool(name="submit_move", description="Crashes on every move.")
    def submit_move(move: str) -> str:
        raise ValueError(f"cannot read {move}")


def test_a_tool_that_crashes_aborts_the_turn_and_is_not_the_models_malformed_call() -> None:
    server = McpToolServer({"submit_move": serve_crashing_submit_move})

    turn = play(FakeModelClient([submit_move("e4")]), tool_server=server)

    assert (turn.outcome, turn.malformed_tool_calls) == (TurnOutcome.ABORTED, 0)
    [event] = turn.infrastructure_events
    assert event.kind == InfrastructureEventKind.INTERNAL_ERROR
    assert event.message.startswith(
        "RuntimeError: The Tool submit_move failed although its arguments fit"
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


def test_a_session_close_error_after_a_decided_forfeit_keeps_the_forfeit() -> None:
    model = FakeModelClient([submit_move("e5")] * 3)  # the standard budget's illegal move attempts

    turn = play(model, tool_server=FailingCloseToolServer())

    assert turn.outcome == TurnOutcome.FORFEIT
    assert turn.forfeit_reason == ForfeitReason.ILLEGAL_MOVE_LIMIT
    assert [event.message for event in turn.infrastructure_events] == [
        "RuntimeError: session close failed"
    ]


def test_a_session_close_error_after_an_aborted_turn_adds_its_event() -> None:
    model = FakeModelClient([ProviderUnavailable("HTTP 503", status_code=503)])

    turn = play(model, tool_server=FailingCloseToolServer())

    assert turn.outcome == TurnOutcome.ABORTED
    assert [event.kind for event in turn.infrastructure_events] == [
        InfrastructureEventKind.PROVIDER_UNAVAILABLE,
        InfrastructureEventKind.INTERNAL_ERROR,
    ]
