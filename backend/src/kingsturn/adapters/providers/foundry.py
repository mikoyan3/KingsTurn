"""Microsoft Foundry model client: the OpenAI-compatible ``/openai/v1/chat/completions`` endpoint.

One endpoint serves every deployment on the Foundry resource (OpenAI, Microsoft, Meta Models);
the deployment name goes in the ``model`` field. Authentication is a Microsoft Entra token by
default (``DefaultAzureCredential``: Azure CLI locally, managed identity in Azure), or an API key.
"""

import json
import logging
import math
import random
import time
from collections.abc import Awaitable, Callable
from dataclasses import replace
from typing import Any

import anyio
import httpx
from azure.core.exceptions import (
    ClientAuthenticationError,
    ServiceRequestError,
    ServiceResponseError,
)

from kingsturn.application.ports.model_client import (
    AssistantMessage,
    MalformedResponse,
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

logger = logging.getLogger(__name__)

COGNITIVE_SERVICES_SCOPE = "https://cognitiveservices.azure.com/.default"
DEFAULT_TIMEOUT_SECONDS = 300.0
RETRYABLE_STATUS = frozenset({408, 429, 500, 502, 503, 504})
# KingsTurn's own faults (credentials, role assignment, deployment name), never the Model's.
CONFIGURATION_STATUS = frozenset({401, 403, 404})
CREDENTIAL_HINT = (
    "Locally: sign in with `az login` or set KINGSTURN_FOUNDRY_API_KEY. In Azure: check that the "
    "managed identity has the 'Cognitive Services OpenAI User' role on the Foundry resource."
)
# Retry policy (docs/thesis/experiments.md): a Provider may ask for at most this long a wait; a
# longer Retry-After means the quota is exhausted, so the call fails instead of stalling the Turn.
MAX_RETRY_AFTER_SECONDS = 120.0
MAX_BACKOFF_SECONDS = 60.0
DEFAULT_DEADLINE_SECONDS = 600.0
# How much of a failed response body an error message quotes; the whole body is kept as the raw
# response.
BODY_EXCERPT_CHARS = 200

TokenProvider = Callable[[], str]
AsyncSleep = Callable[[float], Awaitable[None]]
Clock = Callable[[], float]
Jitter = Callable[[], float]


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
        clock: Clock = time.monotonic,
        jitter: Jitter = random.random,
        deadline_seconds: float = DEFAULT_DEADLINE_SECONDS,
    ) -> None:
        if token_provider is None and api_key is None:
            raise ValueError("FoundryModelClient needs a token provider or an API key")
        self._url = endpoint.rstrip("/") + "/openai/v1/chat/completions"
        self._token_provider = token_provider
        self._api_key = api_key
        self._http = http_client or httpx.AsyncClient(timeout=DEFAULT_TIMEOUT_SECONDS)
        self._max_attempts = max_attempts
        self._sleep = sleep
        self._clock = clock
        self._jitter = jitter
        self._deadline_seconds = deadline_seconds

    async def complete(self, request: ModelRequest) -> ModelResponse:
        """Send one chat-completions call, retrying transient failures with bounded backoff.

        Gives up with ``ProviderUnavailable`` after ``max_attempts``, when the next wait would end
        past ``deadline_seconds`` from the start of the call, or at once when the Provider asks for
        a wait above ``MAX_RETRY_AFTER_SECONDS`` (``quota_exhausted``).
        """
        body = _request_body(request)
        raw_request = json.dumps(body, ensure_ascii=False)
        failures: list[TransientFailure] = []
        started = self._clock()
        for attempt in range(1, self._max_attempts + 1):
            try:
                response = await self._send_once(raw_request, retries=attempt - 1)
            except ProviderUnavailable as failure:
                wait = self._wait_before_retry(attempt, failure)
                elapsed = self._clock() - started
                if (
                    attempt == self._max_attempts
                    or wait is None
                    or elapsed + wait > self._deadline_seconds
                ):
                    failure.earlier_failures = tuple(failures)
                    failure.retries = attempt - 1
                    raise
                logger.warning(
                    "Model call failed; retrying",
                    extra={
                        "model": request.model,
                        "attempt": attempt,
                        "status_code": failure.status_code,
                        "sleep_seconds": wait,
                        "error": str(failure),
                    },
                )
                failures.append(
                    TransientFailure(
                        message=str(failure),
                        status_code=failure.status_code,
                        retry_after_seconds=failure.retry_after_seconds,
                        latency_ms=failure.latency_ms,
                        raw_response=failure.raw_response,
                        possibly_billed=failure.possibly_billed,
                    )
                )
                await self._sleep(wait)
            else:
                return replace(response, transient_failures=tuple(failures))
        raise AssertionError("unreachable")  # pragma: no cover

    def _wait_before_retry(self, attempt: int, failure: ProviderUnavailable) -> float | None:
        """Seconds to wait before the next attempt, or ``None`` when retrying is pointless."""
        if failure.retry_after_seconds is not None:
            if failure.retry_after_seconds > MAX_RETRY_AFTER_SECONDS:
                failure.quota_exhausted = True
                return None
            return failure.retry_after_seconds
        # Full jitter, so parallel Games do not retry in lockstep.
        return min(2.0**attempt, MAX_BACKOFF_SECONDS) * self._jitter()

    async def _send_once(self, raw_request: str, *, retries: int) -> ModelResponse:
        headers = await self._headers(raw_request)
        started = time.perf_counter()
        try:
            response = await self._http.post(
                self._url, content=raw_request.encode(), headers=headers
            )
        except httpx.TimeoutException as error:
            raise ProviderUnavailable(
                f"timeout: {error}",
                raw_request=raw_request,
                # The request was sent; the Provider may have run (and billed) it.
                possibly_billed=not isinstance(error, httpx.ConnectTimeout | httpx.PoolTimeout),
            ) from error
        except httpx.TransportError as error:
            raise ProviderUnavailable(
                f"connection failed: {error}", raw_request=raw_request
            ) from error
        latency_ms = round((time.perf_counter() - started) * 1000)
        excerpt = response.text[:BODY_EXCERPT_CHARS]

        if response.status_code in RETRYABLE_STATUS:
            raise ProviderUnavailable(
                f"HTTP {response.status_code}: {excerpt}",
                status_code=response.status_code,
                retry_after_seconds=_retry_after(response),
                latency_ms=latency_ms,
                raw_request=raw_request,
                raw_response=response.text,
            )
        if response.status_code in CONFIGURATION_STATUS:
            raise ModelClientNotConfigured(
                f"HTTP {response.status_code}: {excerpt}. {CREDENTIAL_HINT}",
                status_code=response.status_code,
                raw_response=response.text,
            )
        if response.status_code >= 400:
            raise ModelRequestRejected(
                f"HTTP {response.status_code}: {excerpt}",
                status_code=response.status_code,
                raw_request=raw_request,
                raw_response=response.text,
            )
        try:
            data = json.loads(response.text)
        except json.JSONDecodeError as error:
            # A 200 that is not JSON comes from a gateway or maintenance page, not from the Model.
            raise ProviderUnavailable(
                f"HTTP {response.status_code} with a non-JSON body: {excerpt}",
                status_code=response.status_code,
                latency_ms=latency_ms,
                raw_request=raw_request,
                raw_response=response.text,
            ) from error
        try:
            return _parse(data, response.text, raw_request, latency_ms, retries)
        except _Malformed as error:
            raise MalformedResponse(
                f"HTTP {response.status_code} {error}: {excerpt}",
                status_code=response.status_code,
                raw_request=raw_request,
                raw_response=response.text,
            ) from error

    async def _headers(self, raw_request: str) -> dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self._api_key is not None:
            headers["api-key"] = self._api_key
        elif self._token_provider is not None:
            try:
                # azure-identity's provider is synchronous and may refresh over the network.
                token = await anyio.to_thread.run_sync(self._token_provider)
            except ClientAuthenticationError as error:
                raise ModelClientNotConfigured(
                    f"Could not get a Microsoft Entra token ({error}). {CREDENTIAL_HINT}"
                ) from error
            except (ServiceRequestError, ServiceResponseError, OSError) as error:
                # The token endpoint (Azure CLI, managed identity) had a blip: retry like the
                # Provider itself, not a configuration fault.
                raise ProviderUnavailable(
                    f"could not reach the Microsoft Entra token endpoint: {error}",
                    raw_request=raw_request,
                ) from error
            except Exception as error:
                raise ModelClientNotConfigured(
                    f"Could not get a Microsoft Entra token ({error}). {CREDENTIAL_HINT}"
                ) from error
            headers["Authorization"] = f"Bearer {token}"
        return headers


SEED_ACCEPTED_BY = frozenset({"gpt-4.1-mini"})
"""Deployments known to accept ``seed`` (#26): it is in the Azure OpenAI chat-completions
reference. Any other Model gets no seed, since an unknown parameter could make the Provider reject
every call. A Game's seed is stored with the Game either way; the raw request shows if it was sent.
Add a Model here once a check against the real deployment shows it accepts the parameter."""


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
        "seed": request.seed if request.model in SEED_ACCEPTED_BY else None,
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


class _Malformed(Exception):  # noqa: N818 - internal signal, re-raised as MalformedResponse
    """The body is JSON but not a well-formed chat completion."""


def _parse(
    data: Any, raw_response: str, raw_request: str, latency_ms: int, retries: int
) -> ModelResponse:
    """Read a completion, checking every field it uses; raises ``_Malformed`` otherwise."""
    body = _object(data, "body")
    choices = body.get("choices")
    if not isinstance(choices, list) or not choices:
        raise _Malformed("without choices")
    choice = _object(choices[0], "choice")
    message = _object(choice.get("message") or {}, "message")
    usage = _object(body.get("usage") or {}, "usage")
    details = _object(usage.get("completion_tokens_details") or {}, "completion_tokens_details")
    raw_calls = message.get("tool_calls") or []
    if not isinstance(raw_calls, list):
        raise _Malformed("with tool_calls that are not a list")
    return ModelResponse(
        content=_text(message.get("content"), "content"),
        tool_calls=tuple(_tool_call(call) for call in raw_calls),
        finish_reason=_text(choice.get("finish_reason"), "finish_reason"),
        usage=TokenUsage(
            input_tokens=_count(usage.get("prompt_tokens"), "prompt_tokens"),
            output_tokens=_count(usage.get("completion_tokens"), "completion_tokens"),
            # OpenAI Models nest the count; gpt-oss puts it at the top level of "usage".
            reasoning_tokens=_count(details.get("reasoning_tokens"), "reasoning_tokens")
            or _count(usage.get("reasoning_tokens"), "reasoning_tokens"),
        ),
        latency_ms=latency_ms,
        raw_request=raw_request,
        raw_response=raw_response,
        retries=retries,
        reasoning_content=_text(message.get("reasoning_content"), "reasoning_content"),
    )


def _tool_call(raw: Any) -> ToolCall:
    call = _object(raw, "tool call")
    function = _object(call.get("function"), "tool call function")
    call_id, name, arguments = call.get("id"), function.get("name"), function.get("arguments")
    if not isinstance(call_id, str) or not isinstance(name, str):
        raise _Malformed("with a tool call missing its id or name")
    if not isinstance(arguments, str):
        raise _Malformed("with tool call arguments that are not JSON text")
    return ToolCall(id=call_id, name=name, arguments=arguments)


def _object(value: Any, what: str) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise _Malformed(f"with a {what} that is not an object")
    return value


def _text(value: Any, what: str) -> str | None:
    if value is not None and not isinstance(value, str):
        raise _Malformed(f"with a {what} that is not text")
    return value


def _count(value: Any, what: str) -> int:
    """A token count; an explicit ``null`` counts as 0."""
    if value is None:
        return 0
    if isinstance(value, bool) or not isinstance(value, int):
        raise _Malformed(f"with a {what} that is not an integer")
    return value


def _retry_after(response: httpx.Response) -> float | None:
    """The wait the Provider asked for, in seconds; ``None`` when absent or not a valid number."""
    for header, scale in (("retry-after-ms", 1000.0), ("retry-after", 1.0)):
        value = response.headers.get(header)
        if value is None:
            continue
        try:
            seconds = float(value) / scale
        except ValueError:
            return None
        return seconds if math.isfinite(seconds) and seconds >= 0 else None
    return None
