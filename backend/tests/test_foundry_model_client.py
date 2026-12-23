"""Contract tests for the Foundry model client (seam 3 in spec #14).

HTTP is replaced by ``httpx.MockTransport``. Successful responses are recordings of real Foundry
responses (``tests/fixtures/foundry``); error responses are synthetic because they are status codes.
No test spends tokens.
"""

import json
import re
from collections.abc import Callable
from pathlib import Path
from typing import Any

import httpx
import pytest
from azure.core.exceptions import ClientAuthenticationError, ServiceRequestError
from azure.identity import CredentialUnavailableError

from fakes import FakeClock
from kingsturn.adapters.providers.foundry import FoundryModelClient
from kingsturn.application.model_call_recording import record_model_call
from kingsturn.application.ports.model_client import (
    AssistantMessage,
    FunctionDefinition,
    MalformedResponse,
    ModelCallFailure,
    ModelClientNotConfigured,
    ModelRequest,
    ModelRequestRejected,
    ProviderUnavailable,
    SystemMessage,
    ToolCall,
    ToolResultMessage,
    UserMessage,
)
from kingsturn.domain.pricing import PRICE_TABLE_V1
from kingsturn.domain.turns import InfrastructureEvent

pytestmark = pytest.mark.anyio

ENDPOINT = "https://example-foundry.openai.azure.com"
FIXTURES = Path(__file__).parent / "fixtures" / "foundry"

SUBMIT_MOVE = FunctionDefinition(
    name="submit_move",
    description="Submit your move in SAN or UCI.",
    parameters={"type": "object", "properties": {"move": {"type": "string"}}, "required": ["move"]},
)


async def no_sleep(_seconds: float) -> None:
    return None


def recorded(name: str) -> dict[str, Any]:
    data: dict[str, Any] = json.loads((FIXTURES / name).read_text(encoding="utf-8"))
    return data


def client_returning(handler: httpx.MockTransport) -> FoundryModelClient:
    return FoundryModelClient(
        endpoint=ENDPOINT,
        token_provider=lambda: "test-token",
        http_client=httpx.AsyncClient(transport=handler),
        max_attempts=1,
    )


def respond_with(
    status: int,
    body: Any = None,
    headers: dict[str, str] | None = None,
    sink: list[httpx.Request] | None = None,
) -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        if sink is not None:
            sink.append(request)
        return httpx.Response(status, json=body, headers=headers)

    return httpx.MockTransport(handler)


async def test_request_carries_model_messages_functions_and_settings() -> None:
    sent: list[httpx.Request] = []
    client = client_returning(respond_with(200, recorded("gpt-4.1-mini-tool-call.json"), sink=sent))

    response = await client.complete(
        ModelRequest(
            model="gpt-4.1-mini",
            messages=(UserMessage("Your move."),),
            functions=(SUBMIT_MOVE,),
            temperature=1.0,
            max_output_tokens=512,
            seed=7,
        )
    )

    request = sent[0]
    assert request.url == f"{ENDPOINT}/openai/v1/chat/completions"
    assert request.headers["authorization"] == "Bearer test-token"
    body = json.loads(request.content)
    assert body == {
        "model": "gpt-4.1-mini",
        "messages": [{"role": "user", "content": "Your move."}],
        "tools": [
            {
                "type": "function",
                "function": {
                    "name": "submit_move",
                    "description": "Submit your move in SAN or UCI.",
                    "parameters": SUBMIT_MOVE.parameters,
                },
            }
        ],
        "temperature": 1.0,
        "max_completion_tokens": 512,
        "seed": 7,
    }
    assert response.raw_request == request.content.decode()


async def test_a_seed_is_not_sent_to_a_model_not_known_to_accept_one() -> None:
    """Seeds are sent where supported (#26): an unknown parameter could make a Provider reject
    every call and abort the Game, so only Models known to accept ``seed`` get it."""
    sent: list[httpx.Request] = []
    client = client_returning(respond_with(200, recorded("Phi-4-plain.json"), sink=sent))

    await client.complete(
        ModelRequest(model="Llama-3.3-70B-Instruct", messages=(UserMessage("Hi"),), seed=7)
    )

    assert "seed" not in json.loads(sent[0].content)


async def test_unset_settings_are_not_sent() -> None:
    sent: list[httpx.Request] = []
    client = client_returning(respond_with(200, recorded("Phi-4-plain.json"), sink=sent))

    await client.complete(ModelRequest(model="Phi-4", messages=(UserMessage("Hi"),)))

    assert json.loads(sent[0].content) == {
        "model": "Phi-4",
        "messages": [{"role": "user", "content": "Hi"}],
    }


async def test_text_reply_is_returned_with_token_usage_and_raw_response() -> None:
    fixture = recorded("Phi-4-plain.json")
    client = client_returning(respond_with(200, fixture))

    response = await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert response.content == fixture["choices"][0]["message"]["content"]
    assert response.tool_calls == ()
    assert response.usage.input_tokens == fixture["usage"]["prompt_tokens"]
    assert response.usage.output_tokens == fixture["usage"]["completion_tokens"]
    assert json.loads(response.raw_response) == fixture
    assert response.latency_ms >= 0


async def test_native_tool_call_is_parsed() -> None:
    fixture = recorded("gpt-4.1-mini-tool-call.json")
    client = client_returning(respond_with(200, fixture))

    response = await client.complete(ModelRequest(model="gpt-4.1-mini", messages=()))

    expected = fixture["choices"][0]["message"]["tool_calls"][0]
    assert len(response.tool_calls) == 1
    call = response.tool_calls[0]
    assert call.id == expected["id"]
    assert call.name == "submit_move"
    assert call.arguments == expected["function"]["arguments"]
    assert response.finish_reason == "tool_calls"


async def test_reasoning_tokens_and_text_are_captured_from_gpt_oss() -> None:
    # gpt-oss reports reasoning tokens at the top level of "usage" (OpenAI Models nest them under
    # "completion_tokens_details") and returns its reasoning as "reasoning_content".
    fixture = recorded("gpt-oss-120b-plain.json")
    client = client_returning(respond_with(200, fixture))

    response = await client.complete(ModelRequest(model="gpt-oss-120b", messages=()))

    assert response.usage.reasoning_tokens == 20
    assert response.reasoning_content == fixture["choices"][0]["message"]["reasoning_content"]
    assert response.content == "ready"


async def test_nested_reasoning_token_count_from_openai_models_is_read() -> None:
    fixture = recorded("gpt-4.1-mini-tool-call.json")
    fixture["usage"]["completion_tokens_details"]["reasoning_tokens"] = 12
    client = client_returning(respond_with(200, fixture))

    response = await client.complete(ModelRequest(model="gpt-4.1-mini", messages=()))

    assert response.usage.reasoning_tokens == 12


async def test_llama_native_tool_call_is_parsed() -> None:
    client = client_returning(respond_with(200, recorded("Llama-3.3-70B-Instruct-tool-call.json")))

    response = await client.complete(ModelRequest(model="Llama-3.3-70B-Instruct", messages=()))

    assert [(c.name, c.arguments) for c in response.tool_calls] == [
        ("submit_move", '{"move": "e4"}')
    ]


@pytest.mark.parametrize("status", [429, 500, 503])
async def test_rate_limits_and_server_errors_are_provider_unavailable(status: int) -> None:
    client = client_returning(respond_with(status, {"error": {"code": "x"}}, {"retry-after": "7"}))

    with pytest.raises(ProviderUnavailable) as raised:
        await client.complete(ModelRequest(model="gpt-4.1-mini", messages=()))

    assert raised.value.status_code == status
    assert raised.value.retry_after_seconds == 7


async def test_timeouts_are_provider_unavailable() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("slow", request=request)

    client = client_returning(httpx.MockTransport(handler))

    with pytest.raises(ProviderUnavailable):
        await client.complete(ModelRequest(model="gpt-4.1-mini", messages=()))


async def test_other_client_errors_are_rejections_with_the_raw_response() -> None:
    fixture = recorded("Phi-4-tools-rejected.json")
    client = client_returning(respond_with(400, fixture))

    with pytest.raises(ModelRequestRejected) as raised:
        await client.complete(ModelRequest(model="Phi-4", messages=(), functions=(SUBMIT_MOVE,)))

    assert raised.value.status_code == 400
    assert json.loads(raised.value.raw_response) == fixture


async def test_transient_failures_are_retried_before_giving_up() -> None:
    attempts: list[int] = []

    def handler(request: httpx.Request) -> httpx.Response:
        attempts.append(1)
        if len(attempts) < 3:
            return httpx.Response(429, json={"error": {}}, headers={"retry-after": "0"})
        return httpx.Response(200, json=recorded("Phi-4-plain.json"))

    client = FoundryModelClient(
        endpoint=ENDPOINT,
        token_provider=lambda: "t",
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
        max_attempts=3,
        sleep=no_sleep,
    )

    response = await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert len(attempts) == 3
    assert response.retries == 2


async def test_failed_attempts_are_reported_with_their_status_codes() -> None:
    statuses = iter([429, 503, 200])

    def handler(request: httpx.Request) -> httpx.Response:
        status = next(statuses)
        if status == 200:
            return httpx.Response(200, json=recorded("Phi-4-plain.json"))
        return httpx.Response(status, json={"error": {}}, headers={"retry-after": "2"})

    client = FoundryModelClient(
        endpoint=ENDPOINT,
        token_provider=lambda: "t",
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
        max_attempts=3,
        sleep=no_sleep,
    )

    response = await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert [f.status_code for f in response.transient_failures] == [429, 503]
    assert [f.retry_after_seconds for f in response.transient_failures] == [2, 2]


async def test_ok_status_without_choices_is_a_rejection() -> None:
    client = client_returning(respond_with(200, {"id": "x", "choices": []}))

    with pytest.raises(ModelRequestRejected) as raised:
        await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert raised.value.status_code == 200


async def test_ok_status_with_a_non_json_body_is_provider_unavailable() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text="<html>maintenance</html>")

    client = client_returning(httpx.MockTransport(handler))

    with pytest.raises(ProviderUnavailable):
        await client.complete(ModelRequest(model="Phi-4", messages=()))


def client_with_token_provider(token_provider: Callable[[], str]) -> FoundryModelClient:
    return FoundryModelClient(
        endpoint=ENDPOINT,
        token_provider=token_provider,
        http_client=httpx.AsyncClient(transport=respond_with(200, recorded("Phi-4-plain.json"))),
        max_attempts=1,
    )


async def test_missing_credentials_are_recorded_as_not_configured() -> None:
    def no_token() -> str:
        # What DefaultAzureCredential raises when no credential in its chain can sign in.
        raise CredentialUnavailableError("DefaultAzureCredential failed to retrieve a token")

    event = await final_event(client_with_token_provider(no_token), model="Phi-4")

    assert event.kind == "not_configured"
    assert "az login" in event.message
    assert (event.status_code, event.raw_response) == (None, None)


async def test_a_bug_in_the_token_provider_is_not_disguised_as_missing_credentials() -> None:
    # Only azure-identity's named errors are configuration faults; anything else is a bug, which
    # the Turn's fault boundary records as an internal error.
    def broken() -> str:
        raise RuntimeError("unexpected")

    with pytest.raises(RuntimeError):
        await client_with_token_provider(broken).complete(ModelRequest(model="Phi-4", messages=()))


async def test_typed_conversation_serialises_to_the_openai_wire_format() -> None:
    # The Agent loop builds typed messages; only the adapter knows the chat-completions shape.
    sent: list[httpx.Request] = []
    client = client_returning(respond_with(200, recorded("gpt-4.1-mini-tool-call.json"), sink=sent))
    call = ToolCall(id="call_1", name="submit_move", arguments='{"move": "e5"}')

    await client.complete(
        ModelRequest(
            model="gpt-4.1-mini",
            messages=(
                SystemMessage("You play chess."),
                UserMessage("Your move."),
                AssistantMessage(content=None, tool_calls=(call,), reasoning_content="hmm"),
                ToolResultMessage(call_id="call_1", content="Illegal move: e5 is not legal."),
            ),
        )
    )

    assert json.loads(sent[0].content)["messages"] == [
        {"role": "system", "content": "You play chess."},
        {"role": "user", "content": "Your move."},
        {
            "role": "assistant",
            "content": None,
            "tool_calls": [
                {
                    "id": "call_1",
                    "type": "function",
                    "function": {"name": "submit_move", "arguments": '{"move": "e5"}'},
                }
            ],
        },
        {"role": "tool", "tool_call_id": "call_1", "content": "Illegal move: e5 is not legal."},
    ]


async def test_assistant_text_reply_is_sent_without_tool_calls() -> None:
    sent: list[httpx.Request] = []
    client = client_returning(respond_with(200, recorded("Phi-4-plain.json"), sink=sent))

    await client.complete(ModelRequest(model="Phi-4", messages=(AssistantMessage("I think e4."),)))

    assert json.loads(sent[0].content)["messages"] == [
        {"role": "assistant", "content": "I think e4."}
    ]


async def test_response_becomes_the_assistant_message_to_append() -> None:
    fixture = recorded("gpt-oss-120b-tool-call.json")
    client = client_returning(respond_with(200, fixture))

    response = await client.complete(ModelRequest(model="gpt-oss-120b", messages=()))

    assert response.as_message() == AssistantMessage(
        content=response.content,
        tool_calls=response.tool_calls,
        reasoning_content=response.reasoning_content,
    )


def retrying_client(
    statuses: list[int],
    clock: FakeClock,
    *,
    headers: dict[str, str] | None = None,
    max_attempts: int = 5,
    jitter: float = 1.0,
    deadline_seconds: float = 600.0,
    attempts: list[int] | None = None,
) -> FoundryModelClient:
    queue = iter(statuses)

    def handler(request: httpx.Request) -> httpx.Response:
        if attempts is not None:
            attempts.append(1)
        status = next(queue)
        if status == 200:
            return httpx.Response(200, json=recorded("Phi-4-plain.json"))
        return httpx.Response(status, json={"error": {}}, headers=headers)

    return FoundryModelClient(
        endpoint=ENDPOINT,
        token_provider=lambda: "t",
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
        max_attempts=max_attempts,
        sleep=clock.sleep,
        clock=clock,
        jitter=lambda: jitter,
        deadline_seconds=deadline_seconds,
    )


async def test_without_retry_after_the_backoff_is_exponential() -> None:
    clock = FakeClock()
    client = retrying_client([503, 503, 200], clock)

    await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert clock.slept == [2.0, 4.0]


async def test_exponential_backoff_has_full_jitter() -> None:
    clock = FakeClock()
    client = retrying_client([503, 503, 200], clock, jitter=0.25)

    await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert clock.slept == [0.5, 1.0]


async def test_a_small_retry_after_is_honoured() -> None:
    clock = FakeClock()
    client = retrying_client([429, 200], clock, headers={"retry-after": "7"})

    await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert clock.slept == [7.0]


async def test_retry_after_ms_is_read_first() -> None:
    clock = FakeClock()
    headers = {"retry-after-ms": "1500", "retry-after": "9"}
    client = retrying_client([429, 200], clock, headers=headers)

    await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert clock.slept == [1.5]


async def test_a_retry_after_above_the_cap_is_quota_exhausted_and_not_retried() -> None:
    clock = FakeClock()
    attempts: list[int] = []
    client = retrying_client([429, 200], clock, headers={"retry-after": "3600"}, attempts=attempts)

    with pytest.raises(ProviderUnavailable) as raised:
        await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert raised.value.quota_exhausted
    assert raised.value.retry_after_seconds == 3600
    assert len(attempts) == 1
    assert clock.slept == []


@pytest.mark.parametrize("value", ["-1", "inf", "nan", "soon"])
async def test_invalid_retry_after_values_fall_back_to_exponential_backoff(value: str) -> None:
    clock = FakeClock()
    client = retrying_client([429, 200], clock, headers={"retry-after": value})

    response = await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert clock.slept == [2.0]
    assert response.transient_failures[0].retry_after_seconds is None


async def test_exhausted_attempts_report_earlier_failures_and_retries() -> None:
    clock = FakeClock()
    client = retrying_client([503, 502, 504], clock, max_attempts=3)

    with pytest.raises(ProviderUnavailable) as raised:
        await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert raised.value.status_code == 504
    assert [f.status_code for f in raised.value.earlier_failures] == [503, 502]
    assert raised.value.retries == 2
    assert clock.slept == [2.0, 4.0]


async def test_retries_stop_at_the_per_call_deadline() -> None:
    clock = FakeClock()
    attempts: list[int] = []
    # Backoff 2 s then 4 s: the second wait would end at 6 s, past the 5 s deadline.
    client = retrying_client([503, 503, 200], clock, deadline_seconds=5.0, attempts=attempts)

    with pytest.raises(ProviderUnavailable) as raised:
        await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert len(attempts) == 2
    assert clock.slept == [2.0]
    assert [f.status_code for f in raised.value.earlier_failures] == [503]


@pytest.mark.parametrize(
    ("headers", "retries", "quota_exhausted"),
    [({"retry-after": "3600"}, 0, True), (None, 1, False)],
)
async def test_giving_up_is_logged_with_the_retries_made_and_whether_the_quota_is_exhausted(
    *,
    headers: dict[str, str] | None,
    retries: int,
    quota_exhausted: bool,
    caplog: pytest.LogCaptureFixture,
) -> None:
    client = retrying_client([429, 429], FakeClock(), headers=headers, max_attempts=2)

    with pytest.raises(ProviderUnavailable):
        await client.complete(ModelRequest(model="Phi-4", messages=()))

    [logged] = [r for r in caplog.records if r.message == "Model call failed; giving up"]
    context = logged.__dict__
    assert (context["model"], context["status_code"]) == ("Phi-4", 429)
    assert (context["retries"], context["quota_exhausted"]) == (retries, quota_exhausted)


def tool_call_body(call: Any) -> dict[str, Any]:
    body = recorded("gpt-4.1-mini-tool-call.json")
    body["choices"][0]["message"]["tool_calls"] = [call]
    return body


MALFORMED_BODIES = {
    "tool call without id": tool_call_body(
        {"type": "function", "function": {"name": "submit_move", "arguments": "{}"}}
    ),
    "arguments as an object": tool_call_body(
        {"id": "c", "type": "function", "function": {"name": "submit_move", "arguments": {}}}
    ),
    "tool call without function": tool_call_body({"id": "c", "type": "function"}),
    "a JSON list": [{"choices": []}],
    "choices as an object": {"choices": {"0": {}}},
    "message as a string": {"choices": [{"message": "e4"}]},
    "usage as a list": {"choices": [{"message": {"content": "e4"}}], "usage": [1, 2]},
}


@pytest.mark.parametrize("body", MALFORMED_BODIES.values(), ids=MALFORMED_BODIES.keys())
async def test_malformed_ok_bodies_are_typed_and_keep_the_raw_data(body: Any) -> None:
    client = client_returning(respond_with(200, body))

    with pytest.raises(MalformedResponse) as raised:
        await client.complete(ModelRequest(model="gpt-4.1-mini", messages=()))

    assert isinstance(raised.value, ModelRequestRejected)
    assert raised.value.status_code == 200
    assert json.loads(raised.value.raw_response) == body
    assert json.loads(raised.value.raw_request)["model"] == "gpt-4.1-mini"


async def test_null_token_counts_become_zero() -> None:
    body = recorded("Phi-4-plain.json")
    body["usage"] = {"prompt_tokens": None, "completion_tokens": None, "reasoning_tokens": None}
    client = client_returning(respond_with(200, body))

    response = await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert (response.usage.input_tokens, response.usage.output_tokens) == (0, 0)
    assert response.usage.reasoning_tokens == 0


@pytest.mark.parametrize("status", [401, 403, 404])
async def test_auth_and_missing_deployment_errors_are_configuration_faults(status: int) -> None:
    client = client_returning(respond_with(status, {"error": {"code": "x"}}))

    with pytest.raises(ModelClientNotConfigured) as raised:
        await client.complete(ModelRequest(model="gpt-4.1-mini", messages=()))

    assert raised.value.status_code == status


@pytest.mark.parametrize("status", [400, 422])
async def test_bad_requests_stay_rejections(status: int) -> None:
    client = client_returning(respond_with(status, {"error": {"code": "x"}}))

    with pytest.raises(ModelRequestRejected):
        await client.complete(ModelRequest(model="gpt-4.1-mini", messages=()))


async def test_token_authentication_errors_are_configuration_faults() -> None:
    def refused() -> str:
        raise ClientAuthenticationError("managed identity has no role")

    client = FoundryModelClient(
        endpoint=ENDPOINT,
        token_provider=refused,
        http_client=httpx.AsyncClient(transport=respond_with(200, recorded("Phi-4-plain.json"))),
        max_attempts=1,
    )

    with pytest.raises(ModelClientNotConfigured):
        await client.complete(ModelRequest(model="Phi-4", messages=()))


async def test_token_endpoint_outages_are_retried_as_provider_unavailable() -> None:
    calls: list[int] = []

    def flaky() -> str:
        calls.append(1)
        if len(calls) == 1:
            raise ServiceRequestError("IMDS endpoint unreachable")
        return "t"

    client = FoundryModelClient(
        endpoint=ENDPOINT,
        token_provider=flaky,
        http_client=httpx.AsyncClient(transport=respond_with(200, recorded("Phi-4-plain.json"))),
        max_attempts=2,
        sleep=no_sleep,
    )

    response = await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert len(calls) == 2
    assert response.retries == 1
    assert "token" in response.transient_failures[0].message


async def test_provider_unavailable_keeps_the_raw_request_and_body() -> None:
    client = client_returning(respond_with(503, {"error": {"code": "busy"}}))

    with pytest.raises(ProviderUnavailable) as raised:
        await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert json.loads(raised.value.raw_request or "")["model"] == "Phi-4"
    assert json.loads(raised.value.raw_response or "") == {"error": {"code": "busy"}}


async def test_retried_attempts_keep_their_raw_bodies() -> None:
    clock = FakeClock()
    client = retrying_client([503, 200], clock)

    response = await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert json.loads(response.transient_failures[0].raw_response or "") == {"error": {}}


async def test_read_timeouts_may_have_been_billed() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("slow", request=request)

    client = client_returning(httpx.MockTransport(handler))

    with pytest.raises(ProviderUnavailable) as raised:
        await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert raised.value.possibly_billed


@pytest.mark.parametrize("path", sorted(FIXTURES.glob("*.json")), ids=lambda p: p.stem)
async def test_every_recorded_foundry_response_is_read(path: Path) -> None:
    # Each recording from the model-access check, in the outcome it must produce.
    fixture = recorded(path.name)
    model = re.sub(r"-(plain|tool-call|tools-rejected|text|text-rejected)$", "", path.stem)

    if path.stem.endswith(("-tools-rejected", "-text-rejected")):
        client = client_returning(respond_with(400, fixture))
        with pytest.raises(ModelRequestRejected) as raised:
            await client.complete(ModelRequest(model=model, messages=(), functions=(SUBMIT_MOVE,)))
        assert json.loads(raised.value.raw_response) == fixture
        return

    client = client_returning(respond_with(200, fixture))
    response = await client.complete(ModelRequest(model=model, messages=()))

    assert response.usage.input_tokens > 0
    assert response.usage.output_tokens > 0
    if path.stem.endswith("-tool-call"):
        assert [call.name for call in response.tool_calls] == ["submit_move"]
        assert "move" in json.loads(response.tool_calls[0].arguments)
    else:
        assert response.tool_calls == ()
        assert response.content


async def final_event(
    client: FoundryModelClient, model: str = "gpt-4.1-mini"
) -> InfrastructureEvent:
    """The Infrastructure event a failed call is recorded as, the way the Agent loop records it."""
    with pytest.raises(ModelCallFailure) as raised:
        await client.complete(ModelRequest(model=model, messages=()))
    event = record_model_call(1, model, raised.value, PRICE_TABLE_V1).final_failure
    assert event is not None
    return event


async def test_a_reply_missing_choices_is_a_rejected_request_that_keeps_the_raw_response() -> None:
    body = recorded("gpt-4.1-mini-plain.json")
    del body["choices"]
    client = client_returning(respond_with(200, body))

    event = await final_event(client)

    assert event.kind == "request_rejected"
    assert event.status_code == 200
    assert event.raw_response is not None
    assert json.loads(event.raw_response) == body
    assert "choices" in event.message


WRONGLY_TYPED_USAGE = {
    "usage as a number": 0,
    "usage as text": "",
    "a count as text": {"prompt_tokens": "12", "completion_tokens": 3},
    "a count as a fraction": {"prompt_tokens": 12, "completion_tokens": 3.5},
    "a count as a boolean": {"prompt_tokens": True, "completion_tokens": 3},
    "details as a list": {
        "prompt_tokens": 1,
        "completion_tokens": 1,
        "completion_tokens_details": [],
    },
}


@pytest.mark.parametrize("usage", WRONGLY_TYPED_USAGE.values(), ids=WRONGLY_TYPED_USAGE.keys())
async def test_a_reply_with_wrongly_typed_usage_is_a_rejected_request_not_a_free_call(
    usage: Any,
) -> None:
    # Usage prices the call: a value that is not a token count must not be read as zero tokens.
    body = recorded("gpt-4.1-mini-plain.json")
    body["usage"] = usage
    client = client_returning(respond_with(200, body))

    event = await final_event(client)

    assert event.kind == "request_rejected"
    assert event.status_code == 200
    assert event.raw_response is not None
    assert json.loads(event.raw_response) == body
