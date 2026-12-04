"""Microsoft Foundry model client: the OpenAI-compatible ``/openai/v1/chat/completions`` endpoint.

One endpoint serves every deployment on the Foundry resource (OpenAI, Microsoft, Meta Models);
the deployment name goes in the ``model`` field. Authentication is a Microsoft Entra token by
default (``DefaultAzureCredential``: Azure CLI locally, managed identity in Azure), or an API key.
"""

import json
import time
from collections.abc import Awaitable, Callable
from dataclasses import replace
from typing import Any

import anyio
import httpx

from kingsturn.application.ports.model_client import (
    AssistantMessage,
    Message,
    ModelClientNotConfigured,
    ModelRequest,
    ModelRequestRejected,
    ModelResponse,
    ProviderUnavailable,
    SystemMessage,
    TokenUsage,
    ToolCall,
    ToolResultMessage,
    TransientFailure,
    UserMessage,
)

COGNITIVE_SERVICES_SCOPE = "https://cognitiveservices.azure.com/.default"
DEFAULT_TIMEOUT_SECONDS = 300.0
RETRYABLE_STATUS = frozenset({408, 429, 500, 502, 503, 504})

TokenProvider = Callable[[], str]
AsyncSleep = Callable[[float], Awaitable[None]]


def entra_token_provider() -> TokenProvider:
    """Bearer tokens from ``DefaultAzureCredential`` (cached and refreshed by azure-identity)."""
    from azure.identity import DefaultAzureCredential, get_bearer_token_provider

    provider: TokenProvider = get_bearer_token_provider(
        DefaultAzureCredential(), COGNITIVE_SERVICES_SCOPE
    )
    return provider


class FoundryModelClient:
    """``ModelClient`` for Foundry deployments, with retries for transient Provider failures."""

    def __init__(
        self,
        *,
        endpoint: str,
        token_provider: TokenProvider | None = None,
        api_key: str | None = None,
        http_client: httpx.AsyncClient | None = None,
        max_attempts: int = 5,
        sleep: AsyncSleep = anyio.sleep,
    ) -> None:
        if token_provider is None and api_key is None:
            raise ValueError("FoundryModelClient needs a token provider or an API key")
        self._url = endpoint.rstrip("/") + "/openai/v1/chat/completions"
        self._token_provider = token_provider
        self._api_key = api_key
        self._http = http_client or httpx.AsyncClient(timeout=DEFAULT_TIMEOUT_SECONDS)
        self._max_attempts = max_attempts
        self._sleep = sleep

    async def complete(self, request: ModelRequest) -> ModelResponse:
        """Send one chat-completions call, retrying transient failures with backoff."""
        body = _request_body(request)
        raw_request = json.dumps(body, ensure_ascii=False)
        failures: list[TransientFailure] = []
        for attempt in range(1, self._max_attempts + 1):
            try:
                response = await self._send_once(raw_request, retries=attempt - 1)
            except ProviderUnavailable as failure:
                if attempt == self._max_attempts:
                    failure.earlier_failures = tuple(failures)
                    raise
                failures.append(
                    TransientFailure(
                        message=str(failure),
                        status_code=failure.status_code,
                        retry_after_seconds=failure.retry_after_seconds,
                        latency_ms=failure.latency_ms,
                    )
                )
                await self._sleep(_backoff_seconds(attempt, failure.retry_after_seconds))
            else:
                return replace(response, transient_failures=tuple(failures))
        raise AssertionError("unreachable")  # pragma: no cover

    async def _send_once(self, raw_request: str, *, retries: int) -> ModelResponse:
        headers = await self._headers()
        started = time.perf_counter()
        try:
            response = await self._http.post(
                self._url, content=raw_request.encode(), headers=headers
            )
        except httpx.TimeoutException as error:
            raise ProviderUnavailable(f"timeout: {error}") from error
        except httpx.TransportError as error:
            raise ProviderUnavailable(f"connection failed: {error}") from error
        latency_ms = round((time.perf_counter() - started) * 1000)

        if response.status_code in RETRYABLE_STATUS:
            raise ProviderUnavailable(
                f"HTTP {response.status_code}: {response.text[:200]}",
                status_code=response.status_code,
                retry_after_seconds=_retry_after(response),
                latency_ms=latency_ms,
            )
        if response.status_code >= 400:
            raise ModelRequestRejected(
                f"HTTP {response.status_code}: {response.text[:200]}",
                status_code=response.status_code,
                raw_request=raw_request,
                raw_response=response.text,
            )
        try:
            data = json.loads(response.text)
        except json.JSONDecodeError as error:
            # A 200 that is not JSON comes from a gateway or maintenance page, not from the Model.
            raise ProviderUnavailable(
                f"HTTP {response.status_code} with a non-JSON body: {response.text[:200]}",
                status_code=response.status_code,
                latency_ms=latency_ms,
            ) from error
        if not data.get("choices"):
            raise ModelRequestRejected(
                f"HTTP {response.status_code} without choices: {response.text[:200]}",
                status_code=response.status_code,
                raw_request=raw_request,
                raw_response=response.text,
            )
        return _parse(data, response.text, raw_request, latency_ms, retries)

    async def _headers(self) -> dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self._api_key is not None:
            headers["api-key"] = self._api_key
        elif self._token_provider is not None:
            try:
                # azure-identity's provider is synchronous and may refresh over the network.
                token = await anyio.to_thread.run_sync(self._token_provider)
            except Exception as error:
                raise ModelClientNotConfigured(
                    f"Could not get a Microsoft Entra token ({error}). Sign in with `az login` "
                    "or set KINGSTURN_FOUNDRY_API_KEY."
                ) from error
            headers["Authorization"] = f"Bearer {token}"
        return headers


def _request_body(request: ModelRequest) -> dict[str, Any]:
    body: dict[str, Any] = {
        "model": request.model,
        "messages": [_wire_message(message) for message in request.messages],
    }
    if request.functions:
        body["tools"] = [
            {
                "type": "function",
                "function": {
                    "name": f.name,
                    "description": f.description,
                    "parameters": dict(f.parameters),
                },
            }
            for f in request.functions
        ]
    optional: dict[str, Any] = {
        "temperature": request.temperature,
        "reasoning_effort": request.reasoning_effort,
        "max_completion_tokens": request.max_output_tokens,
        "stop": list(request.stop) or None,
        "seed": request.seed,
    }
    body.update({key: value for key, value in optional.items() if value is not None})
    return body


def _wire_message(message: Message) -> dict[str, Any]:
    """One typed message in the chat-completions shape."""
    match message:
        case SystemMessage(content=content):
            return {"role": "system", "content": content}
        case UserMessage(content=content):
            return {"role": "user", "content": content}
        case AssistantMessage(content=content, tool_calls=tool_calls):
            # reasoning_content is not sent back: the endpoint does not take it as input.
            wire: dict[str, Any] = {"role": "assistant", "content": content}
            if tool_calls:
                wire["tool_calls"] = [
                    {
                        "id": call.id,
                        "type": "function",
                        "function": {"name": call.name, "arguments": call.arguments},
                    }
                    for call in tool_calls
                ]
            return wire
        case ToolResultMessage(call_id=call_id, content=content):
            return {"role": "tool", "tool_call_id": call_id, "content": content}


def _parse(
    data: dict[str, Any], raw_response: str, raw_request: str, latency_ms: int, retries: int
) -> ModelResponse:
    choice = data["choices"][0]
    message = choice.get("message") or {}
    usage = data.get("usage") or {}
    details = usage.get("completion_tokens_details") or {}
    tool_calls = tuple(
        ToolCall(
            id=call["id"],
            name=call["function"]["name"],
            arguments=call["function"]["arguments"],
        )
        for call in message.get("tool_calls") or ()
    )
    return ModelResponse(
        content=message.get("content"),
        tool_calls=tool_calls,
        finish_reason=choice.get("finish_reason"),
        usage=TokenUsage(
            input_tokens=usage.get("prompt_tokens", 0),
            output_tokens=usage.get("completion_tokens", 0),
            # OpenAI Models nest the count; gpt-oss puts it at the top level of "usage".
            reasoning_tokens=details.get("reasoning_tokens") or usage.get("reasoning_tokens") or 0,
        ),
        latency_ms=latency_ms,
        raw_request=raw_request,
        raw_response=raw_response,
        retries=retries,
        reasoning_content=message.get("reasoning_content"),
    )


def _retry_after(response: httpx.Response) -> float | None:
    value = response.headers.get("retry-after")
    try:
        return float(value) if value is not None else None
    except ValueError:
        return None


def _backoff_seconds(attempt: int, retry_after: float | None) -> float:
    if retry_after is not None:
        return retry_after
    return float(min(2**attempt, 60))
