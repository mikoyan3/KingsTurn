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
from http import HTTPStatus
from typing import Annotated, Any

import anyio
import httpx
from azure.core.exceptions import (
    ClientAuthenticationError,
    ServiceRequestError,
    ServiceResponseError,
)
from pydantic import BaseModel, ConfigDict, Field, SecretStr, ValidationError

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
MonotonicClock = Callable[[], float]
Jitter = Callable[[], float]


def entra_token_provider() -> TokenProvider:
    """Bearer tokens from ``DefaultAzureCredential`` (cached and refreshed by azure-identity)."""
    # Importing it takes over a second, which only a client without an API key has to pay.
    from azure.identity import DefaultAzureCredential, get_bearer_token_provider  # noqa: PLC0415

    provider: TokenProvider = get_bearer_token_provider(
        DefaultAzureCredential(), COGNITIVE_SERVICES_SCOPE
    )
    return provider


def foundry_client(endpoint: str, api_key: SecretStr | None) -> "FoundryModelClient":
    """The client the app and the by-hand scripts use: the API key when one is configured
    (locally only), otherwise Entra ID through ``DefaultAzureCredential``."""
    return FoundryModelClient(
        endpoint=endpoint,
        api_key=api_key.get_secret_value() if api_key else None,
        token_provider=None if api_key else entra_token_provider(),
    )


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
        clock: MonotonicClock = time.monotonic,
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

    async def aclose(self) -> None:
        """Close the HTTP client and its connections; the API's lifespan calls it at shutdown."""
        await self._http.aclose()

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
        if response.status_code >= HTTPStatus.BAD_REQUEST:
            raise ModelRequestRejected(
                f"HTTP {response.status_code}: {excerpt}",
                status_code=response.status_code,
                raw_request=raw_request,
                raw_response=response.text,
            )
        try:
            completion = _Completion.model_validate_json(response.text)
        except ValidationError as error:
            if any(problem["type"] == "json_invalid" for problem in error.errors()):
                # A 200 that is not JSON comes from a gateway or maintenance page, not the Model.
                raise ProviderUnavailable(
                    f"HTTP {response.status_code} with a non-JSON body: {excerpt}",
                    status_code=response.status_code,
                    latency_ms=latency_ms,
                    raw_request=raw_request,
                    raw_response=response.text,
                ) from error
            raise MalformedResponse(
                f"HTTP {response.status_code} with a body that is not a chat completion "
                f"({_first_problem(error)}): {excerpt}",
                status_code=response.status_code,
                raw_request=raw_request,
                raw_response=response.text,
            ) from error
        return _response(completion, response.text, raw_request, latency_ms, retries)

    async def _headers(self, raw_request: str) -> dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self._api_key is not None:
            headers["api-key"] = self._api_key
        elif self._token_provider is not None:
            try:
                # azure-identity's provider is synchronous and may refresh over the network.
                token = await anyio.to_thread.run_sync(self._token_provider)
            except ClientAuthenticationError as error:
                # Also azure-identity's CredentialUnavailableError (no credential in the chain could
                # sign in) and AuthenticationRequiredError, which subclass it.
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


class _Reply(BaseModel):
    """The schema of the part of a chat-completion reply KingsTurn reads.

    Strict: a value of the wrong JSON type is a malformed reply, never coerced (a token count of
    ``"12"`` or ``true`` is not 12 or 1). Fields KingsTurn does not read are ignored, and an
    explicit ``null`` is the same as a missing field.
    """

    model_config = ConfigDict(strict=True, frozen=True, extra="ignore")


class _Function(_Reply):
    name: str
    arguments: str
    """The raw JSON text the Model wrote; parsed by the Agent loop, not here."""


class _ToolCall(_Reply):
    id: str
    function: _Function


class _Message(_Reply):
    content: str | None = None
    reasoning_content: str | None = None
    tool_calls: tuple[_ToolCall, ...] | None = None


class _Choice(_Reply):
    message: _Message | None = None
    finish_reason: str | None = None


class _CompletionTokensDetails(_Reply):
    reasoning_tokens: int | None = None


class _Usage(_Reply):
    prompt_tokens: int | None = None
    completion_tokens: int | None = None
    # OpenAI Models nest the reasoning count; gpt-oss puts it at the top level of "usage".
    completion_tokens_details: _CompletionTokensDetails | None = None
    reasoning_tokens: int | None = None


class _Completion(_Reply):
    choices: Annotated[tuple[_Choice, ...], Field(min_length=1)]
    usage: _Usage | None = None


def _first_problem(error: ValidationError) -> str:
    """Where and why a reply failed the schema, e.g. ``choices: Field required``."""
    problem = error.errors()[0]
    where = ".".join(str(part) for part in problem["loc"]) or "body"
    return f"{where}: {problem['msg']}"


def _response(
    completion: _Completion, raw_response: str, raw_request: str, latency_ms: int, retries: int
) -> ModelResponse:
    """The port's response for a reply that passed the schema (only the first choice is read)."""
    choice = completion.choices[0]
    message = choice.message or _Message()
    usage = completion.usage or _Usage()
    details = usage.completion_tokens_details or _CompletionTokensDetails()
    return ModelResponse(
        content=message.content,
        tool_calls=tuple(
            ToolCall(id=call.id, name=call.function.name, arguments=call.function.arguments)
            for call in message.tool_calls or ()
        ),
        finish_reason=choice.finish_reason,
        usage=TokenUsage(
            input_tokens=usage.prompt_tokens or 0,
            output_tokens=usage.completion_tokens or 0,
            reasoning_tokens=details.reasoning_tokens or usage.reasoning_tokens or 0,
        ),
        latency_ms=latency_ms,
        raw_request=raw_request,
        raw_response=raw_response,
        retries=retries,
        reasoning_content=message.reasoning_content,
    )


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
