"""Microsoft Foundry model client: the OpenAI-compatible ``/openai/v1/chat/completions`` endpoint.

One endpoint serves every deployment on the Foundry resource (OpenAI, Microsoft, Meta Models);
the deployment name goes in the ``model`` field. Authentication is a Microsoft Entra token by
default (``DefaultAzureCredential``: Azure CLI locally, managed identity in Azure), or an API key.
What goes over the wire, and how an answer is read, is in ``foundry_wire.py``.
"""

import json
import logging
import random
import time
from collections.abc import Awaitable, Callable
from dataclasses import replace

import anyio
import httpx
from azure.core.exceptions import (
    ClientAuthenticationError,
    ServiceRequestError,
    ServiceResponseError,
)
from pydantic import SecretStr

from kingsturn.adapters.providers.foundry_wire import CREDENTIAL_HINT, read_reply, request_body
from kingsturn.application.ports.model_client import (
    ModelClientNotConfigured,
    ModelRequest,
    ModelResponse,
    ProviderUnavailable,
    TransientFailure,
)

logger = logging.getLogger(__name__)

COGNITIVE_SERVICES_SCOPE = "https://cognitiveservices.azure.com/.default"
DEFAULT_TIMEOUT_SECONDS = 300.0
# Retry policy (docs/thesis/experiments.md): a Provider may ask for at most this long a wait; a
# longer Retry-After means the quota is exhausted, so the call fails instead of stalling the Turn.
MAX_RETRY_AFTER_SECONDS = 120.0
MAX_BACKOFF_SECONDS = 60.0
DEFAULT_DEADLINE_SECONDS = 600.0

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
        raw_request = json.dumps(request_body(request), ensure_ascii=False)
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
                    _give_up(failure, request.model, failures, retries=attempt - 1)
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
                failures.append(_transient_failure(failure))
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
        return read_reply(response, raw_request=raw_request, latency_ms=latency_ms, retries=retries)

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


def _transient_failure(failure: ProviderUnavailable) -> TransientFailure:
    """The record of a failed attempt that is about to be retried."""
    return TransientFailure(
        message=str(failure),
        status_code=failure.status_code,
        retry_after_seconds=failure.retry_after_seconds,
        latency_ms=failure.latency_ms,
        raw_response=failure.raw_response,
        possibly_billed=failure.possibly_billed,
    )


def _give_up(
    failure: ProviderUnavailable,
    model: str,
    earlier_failures: list[TransientFailure],
    *,
    retries: int,
) -> None:
    """Complete the failure that ends a call with the attempts made before it, and log it."""
    failure.earlier_failures = tuple(earlier_failures)
    failure.retries = retries
    logger.error(
        "Model call failed; giving up",
        extra={
            "model": model,
            "retries": failure.retries,
            "status_code": failure.status_code,
            "quota_exhausted": failure.quota_exhausted,
            "error": str(failure),
        },
    )
