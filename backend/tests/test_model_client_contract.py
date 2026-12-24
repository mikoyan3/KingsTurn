"""One contract for every ``ModelClient``: the fake used in tests and the Foundry adapter.

Each scenario is set up per implementation (a script for the fake, synthetic HTTP for Foundry) and
checked with the same assertions, so a test that passes with the fake says something about the real
client.
"""

import json
from collections.abc import Callable
from typing import Any, Protocol

import httpx
import pytest

from fakes import FakeModelClient, Reply, rate_limited, tool_call, unavailable_after
from kingsturn.adapters.providers.foundry import FoundryModelClient
from kingsturn.application.ports.model_client import (
    AssistantMessage,
    ModelClient,
    ModelRequest,
    ProviderUnavailable,
    ToolCall,
    UserMessage,
)

pytestmark = pytest.mark.anyio

MODEL = "gpt-4.1-mini"
REQUEST = ModelRequest(model=MODEL, messages=(UserMessage("Your move."),), temperature=1.0)


class Scenarios(Protocol):
    """Builds a client that behaves as each contract scenario needs."""

    def text_reply(self, content: str) -> ModelClient: ...
    def tool_call(self, name: str, arguments: str) -> ModelClient: ...
    def unavailable(self) -> ModelClient: ...
    def retried_once_then_text(self, content: str) -> ModelClient: ...
    def unavailable_after_a_retry(self) -> ModelClient: ...


class FakeScenarios:
    def text_reply(self, content: str) -> ModelClient:
        return FakeModelClient([Reply(content=content)])

    def tool_call(self, name: str, arguments: str) -> ModelClient:
        return FakeModelClient([Reply(tool_calls=(tool_call(name, arguments),))])

    def unavailable(self) -> ModelClient:
        return FakeModelClient([ProviderUnavailable("HTTP 503", status_code=503)])

    def retried_once_then_text(self, content: str) -> ModelClient:
        return FakeModelClient([Reply(content=content, transient_failures=(rate_limited(),))])

    def unavailable_after_a_retry(self) -> ModelClient:
        return FakeModelClient([unavailable_after((rate_limited(),), "HTTP 503", status_code=503)])


def _completion(message: dict[str, Any], finish_reason: str) -> dict[str, Any]:
    return {
        "choices": [{"index": 0, "message": message, "finish_reason": finish_reason}],
        "usage": {"prompt_tokens": 50, "completion_tokens": 10},
    }


class FoundryScenarios:
    def _client(self, *responses: httpx.Response) -> ModelClient:
        queue = iter(responses)

        def handler(request: httpx.Request) -> httpx.Response:
            return next(queue)

        async def no_sleep(_seconds: float) -> None:
            return None

        return FoundryModelClient(
            endpoint="https://example-foundry.openai.azure.com",
            api_key="test-key",
            http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
            max_attempts=2,
            sleep=no_sleep,
        )

    def text_reply(self, content: str) -> ModelClient:
        body = _completion({"role": "assistant", "content": content}, "stop")
        return self._client(httpx.Response(200, json=body))

    def tool_call(self, name: str, arguments: str) -> ModelClient:
        call = {
            "id": "call_1",
            "type": "function",
            "function": {"name": name, "arguments": arguments},
        }
        body = _completion(
            {"role": "assistant", "content": None, "tool_calls": [call]}, "tool_calls"
        )
        return self._client(httpx.Response(200, json=body))

    def unavailable(self) -> ModelClient:
        busy = httpx.Response(503, json={"error": {}})
        return self._client(busy, busy)

    def retried_once_then_text(self, content: str) -> ModelClient:
        body = _completion({"role": "assistant", "content": content}, "stop")
        return self._client(
            httpx.Response(429, json={"error": {}}, headers={"retry-after": "1"}),
            httpx.Response(200, json=body),
        )

    def unavailable_after_a_retry(self) -> ModelClient:
        return self._client(
            httpx.Response(429, json={"error": {}}, headers={"retry-after": "1"}),
            httpx.Response(503, json={"error": {}}),
        )


IMPLEMENTATIONS: dict[str, Callable[[], Scenarios]] = {
    "fake": FakeScenarios,
    "foundry": FoundryScenarios,
}


@pytest.fixture(params=list(IMPLEMENTATIONS.values()), ids=list(IMPLEMENTATIONS))
def scenarios(request: pytest.FixtureRequest) -> Scenarios:
    factory: Callable[[], Scenarios] = request.param
    return factory()


async def test_a_text_reply_comes_back_with_raw_data_and_usage(scenarios: Scenarios) -> None:
    response = await scenarios.text_reply("I play e4.").complete(REQUEST)

    assert response.content == "I play e4."
    assert response.tool_calls == ()
    assert json.loads(response.raw_request)["model"] == MODEL
    [choice] = json.loads(response.raw_response)["choices"]
    assert choice["message"]["content"] == "I play e4."
    assert response.usage.input_tokens > 0
    assert response.retries == 0
    assert response.transient_failures == ()


async def test_a_tool_call_comes_back_with_id_name_and_raw_arguments(scenarios: Scenarios) -> None:
    response = await scenarios.tool_call("submit_move", '{"move": "e4"}').complete(REQUEST)

    [call] = response.tool_calls
    assert (call.name, call.arguments) == ("submit_move", '{"move": "e4"}')
    assert call.id == "call_1"
    assert response.finish_reason == "tool_calls"


async def test_a_text_reply_becomes_the_message_to_append(scenarios: Scenarios) -> None:
    response = await scenarios.text_reply("I play e4.").complete(REQUEST)

    assert response.as_message() == AssistantMessage("I play e4.")


async def test_a_tool_call_reply_becomes_the_message_to_append(scenarios: Scenarios) -> None:
    response = await scenarios.tool_call("submit_move", '{"move": "e4"}').complete(REQUEST)

    call = ToolCall(id="call_1", name="submit_move", arguments='{"move": "e4"}')
    assert response.as_message() == AssistantMessage(content=None, tool_calls=(call,))


async def test_an_unavailable_provider_raises_provider_unavailable(scenarios: Scenarios) -> None:
    with pytest.raises(ProviderUnavailable):
        await scenarios.unavailable().complete(REQUEST)


async def test_retried_failures_are_reported_with_the_response(scenarios: Scenarios) -> None:
    response = await scenarios.retried_once_then_text("e4").complete(REQUEST)

    assert response.content == "e4"
    assert response.retries == 1
    assert [failure.status_code for failure in response.transient_failures] == [429]


async def test_a_final_failure_carries_the_failed_attempts_before_it(scenarios: Scenarios) -> None:
    with pytest.raises(ProviderUnavailable) as raised:
        await scenarios.unavailable_after_a_retry().complete(REQUEST)

    assert [failure.status_code for failure in raised.value.earlier_failures] == [429]
    assert raised.value.retries == 1
