"""Contract tests for the Foundry model client (seam 3 in spec #14).

HTTP is replaced by ``httpx.MockTransport``. Successful responses are recordings of real Foundry
responses (``tests/fixtures/foundry``); error responses are synthetic because they are status codes.
No test spends tokens.
"""

import json
from pathlib import Path
from typing import Any

import httpx
import pytest

from kingsturn.adapters.providers.foundry import FoundryModelClient
from kingsturn.application.ports.model_client import (
    AssistantMessage,
    FunctionDefinition,
    ModelClientNotConfigured,
    ModelRequest,
    ModelRequestRejected,
    ProviderUnavailable,
    SystemMessage,
    ToolCall,
    ToolResultMessage,
    UserMessage,
)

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


async def test_missing_credentials_are_a_configuration_error() -> None:
    def no_token() -> str:
        raise RuntimeError("no Azure CLI sign-in")

    client = FoundryModelClient(
        endpoint=ENDPOINT,
        token_provider=no_token,
        http_client=httpx.AsyncClient(transport=respond_with(200, recorded("Phi-4-plain.json"))),
    )

    with pytest.raises(ModelClientNotConfigured):
        await client.complete(ModelRequest(model="Phi-4", messages=()))


async def test_backoff_awaits_the_injected_async_sleep() -> None:
    statuses = iter([503, 429, 200])
    slept: list[float] = []

    async def record_sleep(seconds: float) -> None:
        slept.append(seconds)

    def handler(request: httpx.Request) -> httpx.Response:
        status = next(statuses)
        if status == 200:
            return httpx.Response(200, json=recorded("Phi-4-plain.json"))
        headers = {"retry-after": "3"} if status == 429 else None
        return httpx.Response(status, json={"error": {}}, headers=headers)

    client = FoundryModelClient(
        endpoint=ENDPOINT,
        token_provider=lambda: "t",
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
        max_attempts=3,
        sleep=record_sleep,
    )

    await client.complete(ModelRequest(model="Phi-4", messages=()))

    assert slept == [2.0, 3.0]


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
