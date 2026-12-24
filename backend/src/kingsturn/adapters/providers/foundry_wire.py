"""The wire format of Foundry's chat-completions endpoint: the request body KingsTurn sends, and
what each answer is, a ``ModelResponse`` or one of the port's failures.

``foundry.py`` does the sending: authentication, retries and their policy.
"""

import math
from http import HTTPStatus
from typing import Annotated

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from kingsturn.application.ports.json_value import JsonValue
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
    UserMessage,
)

RETRYABLE_STATUS = frozenset({408, 429, 500, 502, 503, 504})
# KingsTurn's own faults (credentials, role assignment, deployment name), never the Model's.
CONFIGURATION_STATUS = frozenset({401, 403, 404})
CREDENTIAL_HINT = (
    "Locally: sign in with `az login` or set KINGSTURN_FOUNDRY_API_KEY. In Azure: check that the "
    "managed identity has the 'Cognitive Services OpenAI User' role on the Foundry resource."
)
# How much of a failed response body an error message quotes; the whole body is kept as the raw
# response.
BODY_EXCERPT_CHARS = 200

SEED_ACCEPTED_BY = frozenset({"gpt-4.1-mini"})
"""Deployments known to accept ``seed`` (#26): it is in the Azure OpenAI chat-completions
reference. Any other Model gets no seed, since an unknown parameter could make the Provider reject
every call. A Game's seed is stored with the Game either way; the raw request shows if it was sent.
Add a Model here once a check against the real deployment shows it accepts the parameter."""


def request_body(request: ModelRequest) -> dict[str, JsonValue]:
    """The chat-completions body of ``request``; a setting left as ``None`` is not in it."""
    body: dict[str, JsonValue] = {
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
    optional: dict[str, JsonValue] = {
        "temperature": request.temperature,
        "reasoning_effort": request.reasoning_effort,
        "max_completion_tokens": request.max_output_tokens,
        "stop": list(request.stop) or None,
        "seed": request.seed if request.model in SEED_ACCEPTED_BY else None,
    }
    body.update({key: value for key, value in optional.items() if value is not None})
    return body


def _wire_message(message: Message) -> dict[str, JsonValue]:
    """One typed message in the chat-completions shape."""
    match message:
        case SystemMessage(content=content):
            return {"role": "system", "content": content}
        case UserMessage(content=content):
            return {"role": "user", "content": content}
        case AssistantMessage(content=content, tool_calls=tool_calls):
            # reasoning_content is not sent back: the endpoint does not take it as input.
            wire: dict[str, JsonValue] = {"role": "assistant", "content": content}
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


def read_reply(
    response: httpx.Response, *, raw_request: str, latency_ms: int, retries: int
) -> ModelResponse:
    """What the Provider answered to ``raw_request``.

    Raises ``ProviderUnavailable`` for a status worth retrying or a success that is not JSON,
    ``ModelClientNotConfigured`` for one that is KingsTurn's fault, ``ModelRequestRejected`` for
    any other error status, and ``MalformedResponse`` for JSON that is not a chat completion.
    """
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
    completion = _completion(response, raw_request=raw_request, latency_ms=latency_ms)
    return _model_response(completion, response.text, raw_request, latency_ms, retries)


def _completion(response: httpx.Response, *, raw_request: str, latency_ms: int) -> _Completion:
    """The chat completion in the body of a successful ``response``."""
    excerpt = response.text[:BODY_EXCERPT_CHARS]
    try:
        return _Completion.model_validate_json(response.text)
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


def _first_problem(error: ValidationError) -> str:
    """Where and why a reply failed the schema, e.g. ``choices: Field required``."""
    problem = error.errors()[0]
    where = ".".join(str(part) for part in problem["loc"]) or "body"
    return f"{where}: {problem['msg']}"


def _model_response(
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
