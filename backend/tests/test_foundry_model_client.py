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
    FunctionDefinition,
    ModelClientNotConfigured,
    ModelRequest,
    ModelRequestRejected,
    ProviderUnavailable,
)

ENDPOINT = "https://example-foundry.openai.azure.com"
FIXTURES = Path(__file__).parent / "fixtures" / "foundry"

SUBMIT_MOVE = FunctionDefinition(
    name="submit_move",
    description="Submit your move in SAN or UCI.",
    parameters={"type": "object", "properties": {"move": {"type": "string"}}, "required": ["move"]},
)


def recorded(name: str) -> dict[str, Any]:
    data: dict[str, Any] = json.loads((FIXTURES / name).read_text(encoding="utf-8"))
    return data


def client_returning(handler: httpx.MockTransport) -> FoundryModelClient:
    return FoundryModelClient(
        endpoint=ENDPOINT,
        token_provider=lambda: "test-token",
        http_client=httpx.Client(transport=handler),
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


def test_request_carries_deployment_messages_functions_and_settings() -> None:
    sent: list[httpx.Request] = []
    client = client_returning(respond_with(200, recorded("gpt-4.1-mini-tool-call.json"), sink=sent))

    response = client.complete(
        ModelRequest(
            deployment="gpt-4.1-mini",
            messages=({"role": "user", "content": "Your move."},),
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


def test_unset_settings_are_not_sent() -> None:
    sent: list[httpx.Request] = []
    client = client_returning(respond_with(200, recorded("Phi-4-plain.json"), sink=sent))

    client.complete(ModelRequest(deployment="Phi-4", messages=({"role": "user", "content": "Hi"},)))

    assert json.loads(sent[0].content) == {
        "model": "Phi-4",
        "messages": [{"role": "user", "content": "Hi"}],
    }


def test_text_reply_is_returned_with_token_usage_and_raw_response() -> None:
    fixture = recorded("Phi-4-plain.json")
    client = client_returning(respond_with(200, fixture))

    response = client.complete(ModelRequest(deployment="Phi-4", messages=()))

    assert response.content == fixture["choices"][0]["message"]["content"]
    assert response.tool_calls == ()
    assert response.usage.input_tokens == fixture["usage"]["prompt_tokens"]
    assert response.usage.output_tokens == fixture["usage"]["completion_tokens"]
    assert json.loads(response.raw_response) == fixture
    assert response.latency_ms >= 0


def test_native_tool_call_is_parsed() -> None:
    fixture = recorded("gpt-4.1-mini-tool-call.json")
    client = client_returning(respond_with(200, fixture))

    response = client.complete(ModelRequest(deployment="gpt-4.1-mini", messages=()))

    expected = fixture["choices"][0]["message"]["tool_calls"][0]
    assert len(response.tool_calls) == 1
    call = response.tool_calls[0]
    assert call.id == expected["id"]
    assert call.name == "submit_move"
    assert call.arguments == expected["function"]["arguments"]
    assert response.finish_reason == "tool_calls"


def test_reasoning_tokens_and_text_are_captured_from_gpt_oss() -> None:
    # gpt-oss reports reasoning tokens at the top level of "usage" (OpenAI Models nest them under
    # "completion_tokens_details") and returns its reasoning as "reasoning_content".
    fixture = recorded("gpt-oss-120b-plain.json")
    client = client_returning(respond_with(200, fixture))

    response = client.complete(ModelRequest(deployment="gpt-oss-120b", messages=()))

    assert response.usage.reasoning_tokens == 20
    assert response.reasoning_content == fixture["choices"][0]["message"]["reasoning_content"]
    assert response.content == "ready"


def test_nested_reasoning_token_count_from_openai_models_is_read() -> None:
    fixture = recorded("gpt-4.1-mini-tool-call.json")
    fixture["usage"]["completion_tokens_details"]["reasoning_tokens"] = 12
    client = client_returning(respond_with(200, fixture))

    response = client.complete(ModelRequest(deployment="gpt-4.1-mini", messages=()))

    assert response.usage.reasoning_tokens == 12


def test_llama_native_tool_call_is_parsed() -> None:
    client = client_returning(respond_with(200, recorded("Llama-3.3-70B-Instruct-tool-call.json")))

    response = client.complete(ModelRequest(deployment="Llama-3.3-70B-Instruct", messages=()))

    assert [(c.name, c.arguments) for c in response.tool_calls] == [
        ("submit_move", '{"move": "e4"}')
    ]


@pytest.mark.parametrize("status", [429, 500, 503])
def test_rate_limits_and_server_errors_are_provider_unavailable(status: int) -> None:
    client = client_returning(respond_with(status, {"error": {"code": "x"}}, {"retry-after": "7"}))

    with pytest.raises(ProviderUnavailable) as raised:
        client.complete(ModelRequest(deployment="gpt-4.1-mini", messages=()))

    assert raised.value.status_code == status
    assert raised.value.retry_after_seconds == 7


def test_timeouts_are_provider_unavailable() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("slow", request=request)

    client = client_returning(httpx.MockTransport(handler))

    with pytest.raises(ProviderUnavailable):
        client.complete(ModelRequest(deployment="gpt-4.1-mini", messages=()))


def test_other_client_errors_are_rejections_with_the_raw_response() -> None:
    fixture = recorded("Phi-4-tools-rejected.json")
    client = client_returning(respond_with(400, fixture))

    with pytest.raises(ModelRequestRejected) as raised:
        client.complete(ModelRequest(deployment="Phi-4", messages=(), functions=(SUBMIT_MOVE,)))

    assert raised.value.status_code == 400
    assert json.loads(raised.value.raw_response) == fixture


def test_transient_failures_are_retried_before_giving_up() -> None:
    attempts: list[int] = []

    def handler(request: httpx.Request) -> httpx.Response:
        attempts.append(1)
        if len(attempts) < 3:
            return httpx.Response(429, json={"error": {}}, headers={"retry-after": "0"})
        return httpx.Response(200, json=recorded("Phi-4-plain.json"))

    client = FoundryModelClient(
        endpoint=ENDPOINT,
        token_provider=lambda: "t",
        http_client=httpx.Client(transport=httpx.MockTransport(handler)),
        max_attempts=3,
        sleep=lambda _seconds: None,
    )

    response = client.complete(ModelRequest(deployment="Phi-4", messages=()))

    assert len(attempts) == 3
    assert response.retries == 2


def test_failed_attempts_are_reported_with_their_status_codes() -> None:
    statuses = iter([429, 503, 200])

    def handler(request: httpx.Request) -> httpx.Response:
        status = next(statuses)
        if status == 200:
            return httpx.Response(200, json=recorded("Phi-4-plain.json"))
        return httpx.Response(status, json={"error": {}}, headers={"retry-after": "2"})

    client = FoundryModelClient(
        endpoint=ENDPOINT,
        token_provider=lambda: "t",
        http_client=httpx.Client(transport=httpx.MockTransport(handler)),
        max_attempts=3,
        sleep=lambda _seconds: None,
    )

    response = client.complete(ModelRequest(deployment="Phi-4", messages=()))

    assert [f.status_code for f in response.transient_failures] == [429, 503]
    assert [f.retry_after_seconds for f in response.transient_failures] == [2, 2]


def test_ok_status_without_choices_is_a_rejection() -> None:
    client = client_returning(respond_with(200, {"id": "x", "choices": []}))

    with pytest.raises(ModelRequestRejected) as raised:
        client.complete(ModelRequest(deployment="Phi-4", messages=()))

    assert raised.value.status_code == 200


def test_ok_status_with_a_non_json_body_is_provider_unavailable() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text="<html>maintenance</html>")

    client = client_returning(httpx.MockTransport(handler))

    with pytest.raises(ProviderUnavailable):
        client.complete(ModelRequest(deployment="Phi-4", messages=()))


def test_missing_credentials_are_a_configuration_error() -> None:
    def no_token() -> str:
        raise RuntimeError("no Azure CLI sign-in")

    client = FoundryModelClient(
        endpoint=ENDPOINT,
        token_provider=no_token,
        http_client=httpx.Client(transport=respond_with(200, recorded("Phi-4-plain.json"))),
    )

    with pytest.raises(ModelClientNotConfigured):
        client.complete(ModelRequest(deployment="Phi-4", messages=()))
