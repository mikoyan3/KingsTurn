"""The ``ModelClient`` port: how the application asks a Model for one response.

Messages use the OpenAI chat-completions shape (role/content/tool_calls), the common format of
every Provider KingsTurn talks to. Adapters translate to and from their Provider's API and always
return the exact raw request and response, because those are the research data of a Turn.
"""

from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any, Literal, Protocol

ReasoningEffort = Literal["low", "medium", "high"]


@dataclass(frozen=True)
class FunctionDefinition:
    """A Tool offered to the Model through native function calling."""

    name: str
    description: str
    parameters: Mapping[str, Any]


@dataclass(frozen=True)
class ModelRequest:
    """One model call. Settings left as ``None`` are not sent, so the Provider default applies."""

    deployment: str
    messages: tuple[Mapping[str, Any], ...]
    functions: tuple[FunctionDefinition, ...] = ()
    temperature: float | None = None
    reasoning_effort: ReasoningEffort | None = None
    max_output_tokens: int | None = None
    stop: tuple[str, ...] = ()
    seed: int | None = None


@dataclass(frozen=True)
class ToolCall:
    """A native tool call requested by the Model. ``arguments`` is the raw JSON text it wrote."""

    id: str
    name: str
    arguments: str


@dataclass(frozen=True)
class TokenUsage:
    """Tokens billed for one model call. ``reasoning_tokens`` are part of ``output_tokens``."""

    input_tokens: int
    output_tokens: int
    reasoning_tokens: int = 0


@dataclass(frozen=True)
class TransientFailure:
    """One failed attempt that was retried: an infrastructure event, never charged to the Agent."""

    message: str
    status_code: int | None
    retry_after_seconds: float | None
    latency_ms: int


@dataclass(frozen=True)
class ModelResponse:
    """What the Model answered, plus everything needed to reproduce and price the call."""

    content: str | None
    tool_calls: tuple[ToolCall, ...]
    finish_reason: str | None
    usage: TokenUsage
    latency_ms: int
    raw_request: str
    raw_response: str
    retries: int = 0
    reasoning_content: str | None = field(default=None)
    transient_failures: tuple[TransientFailure, ...] = ()


class ProviderUnavailable(Exception):  # noqa: N818 - domain wording, not "...Error"
    """The Provider failed for reasons outside the Model's control (rate limit, 5xx, timeout).

    Never charged to the Agent: the Agent loop records it as an infrastructure event.
    """

    def __init__(
        self,
        message: str,
        *,
        status_code: int | None = None,
        retry_after_seconds: float | None = None,
        latency_ms: int = 0,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.retry_after_seconds = retry_after_seconds
        self.latency_ms = latency_ms
        # Earlier failed attempts of the same call, filled in when retries are exhausted.
        self.earlier_failures: tuple[TransientFailure, ...] = ()


class ModelClientNotConfigured(Exception):  # noqa: N818 - domain wording, not "...Error"
    """The client cannot authenticate or is misconfigured (e.g. no Azure sign-in). Not retryable."""


class ModelRequestRejected(Exception):  # noqa: N818 - domain wording, not "...Error"
    """The Provider refused the request itself (e.g. an unsupported parameter). Not retryable."""

    def __init__(
        self, message: str, *, status_code: int, raw_request: str, raw_response: str
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.raw_request = raw_request
        self.raw_response = raw_response


class ModelClient(Protocol):
    """Sends one model call and returns the Model's response."""

    async def complete(self, request: ModelRequest) -> ModelResponse:
        """Send ``request``; raises ``ProviderUnavailable`` or ``ModelRequestRejected``.

        Asynchronous because the Agent loop is: it talks to the in-process MCP server through the
        async MCP SDK, and backoff sleeps must not block other Games (ADR-0015).
        """
        ...
