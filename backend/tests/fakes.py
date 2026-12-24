"""Test doubles shared across the suite.

``FakeModelClient`` plays a scripted Model: each ``complete`` call takes the next item of its script
and records the request it was given. No tokens, no network. It obeys the same contract as the
Foundry adapter (``test_model_client_contract.py``), so tests built on it hold for the real client.
"""

import asyncio
import json
import threading
from collections import deque
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
from typing import TypedDict, Unpack

import chess

from kingsturn.application.ports.json_value import JsonObject
from kingsturn.application.ports.model_client import (
    AssistantMessage,
    Message,
    ModelRequest,
    ModelResponse,
    ProviderUnavailable,
    SystemMessage,
    TokenUsage,
    ToolCall,
    ToolResultMessage,
    TransientFailure,
    UserMessage,
)
from kingsturn.domain.move_quality import EngineLine
from kingsturn.domain.referee import RefereeSettings


@dataclass(frozen=True)
class Reply:
    """One scripted answer of the fake Model.

    ``transient_failures`` are failed attempts the fake pretends it retried before answering.
    ``finish_reason`` overrides the default (``tool_calls`` with tool calls, else ``stop``), e.g.
    ``length`` for a reply cut off at the output-token limit.
    """

    content: str | None = None
    tool_calls: tuple[ToolCall, ...] = ()
    reasoning_content: str | None = None
    input_tokens: int = 100
    output_tokens: int = 20
    reasoning_tokens: int = 0
    transient_failures: tuple[TransientFailure, ...] = ()
    finish_reason: str | None = None


ScriptItem = Reply | BaseException | Callable[[ModelRequest], "Reply | BaseException"]


def _argument_text(arguments: JsonObject | str) -> str:
    return arguments if isinstance(arguments, str) else json.dumps(arguments)


def tool_call(name: str, arguments: JsonObject | str, call_id: str = "call_1") -> ToolCall:
    """A native tool call; ``arguments`` given as a dict are written as JSON text."""
    return ToolCall(id=call_id, name=name, arguments=_argument_text(arguments))


def tool_call_block(name: str, arguments: JsonObject | str) -> str:
    """A ``text`` protocol tool call block, as a Provider that honours the stop sequence returns
    it: without the closing tag. ``arguments`` are written as for ``tool_call``."""
    return f'<tool_call>\n{{"name": "{name}", "arguments": {_argument_text(arguments)}}}\n'


class ReplyFields(TypedDict, total=False):
    """What a test may set on the ``Reply`` that ``submit_move`` builds."""

    content: str | None
    reasoning_content: str | None
    input_tokens: int
    output_tokens: int
    transient_failures: tuple[TransientFailure, ...]


def submit_move(move: str, call_id: str = "call_1", **reply: Unpack[ReplyFields]) -> Reply:
    """A reply that calls ``submit_move`` with ``move``."""
    return Reply(tool_calls=(tool_call("submit_move", {"move": move}, call_id),), **reply)


def rate_limited(retry_after_seconds: float = 1.0) -> TransientFailure:
    """A retried HTTP 429, as the Foundry adapter reports it."""
    return TransientFailure(
        message="HTTP 429: rate limited",
        status_code=429,
        retry_after_seconds=retry_after_seconds,
        latency_ms=3,
        raw_response='{"error": {"code": "429"}}',
    )


def unavailable_after(
    earlier: tuple[TransientFailure, ...],
    message: str,
    *,
    status_code: int | None = None,
    latency_ms: int = 0,
) -> ProviderUnavailable:
    """A ``ProviderUnavailable`` as the Foundry adapter raises it once its retries ran out.

    It carries the failed attempts before it (``earlier_failures``) and their count (``retries``).
    ``status_code`` and ``latency_ms`` are those of the final failure.
    """
    final = ProviderUnavailable(message, status_code=status_code, latency_ms=latency_ms)
    final.earlier_failures = earlier
    final.retries = len(earlier)
    return final


class ScriptExhausted(BaseException):
    """The code under test made more model calls than the test scripted.

    A ``BaseException`` so the Agent loop's internal-error handler (#54) cannot turn a scripting
    mistake into an aborted Game: the test fails loudly instead.
    """


class FakeModelClient:
    """A ``ModelClient`` that answers from a script and records every request."""

    def __init__(self, script: Iterable[ScriptItem] = ()) -> None:
        self._script: deque[ScriptItem] = deque(script)
        self.requests: list[ModelRequest] = []

    def add(self, *items: ScriptItem) -> None:
        """Append items to the script."""
        self._script.extend(items)

    @property
    def remaining(self) -> int:
        """Script items not yet used."""
        return len(self._script)

    async def complete(self, request: ModelRequest) -> ModelResponse:
        self.requests.append(request)
        if not self._script:
            raise ScriptExhausted(f"no scripted reply for model call {len(self.requests)}")
        item = self._script.popleft()
        if callable(item) and not isinstance(item, BaseException):
            item = item(request)
        if isinstance(item, BaseException):
            raise item
        return _response(request, item)


class GatedModelClient:
    """Answers like ``inner``, but only when the test lets it: one ``release()`` per model call.

    Each call announces itself on ``arrived`` before it waits, so the test can block on that instead
    of sleeping. The wait happens in a thread so the app's event loop (which also serves the test's
    HTTP requests) is never blocked.
    """

    def __init__(self, inner: FakeModelClient) -> None:
        self._inner = inner
        self._permits = threading.Semaphore(0)
        self.arrived = threading.Semaphore(0)

    def release(self, calls: int = 1) -> None:
        for _ in range(calls):
            self._permits.release()

    def wait_for_call(self) -> None:
        assert self.arrived.acquire(timeout=10), "the worker never made a model call"

    async def complete(self, request: ModelRequest) -> ModelResponse:
        self.arrived.release()
        released = await asyncio.to_thread(self._permits.acquire, blocking=True, timeout=10)
        assert released, "never released"
        return await self._inner.complete(request)


def wire_request(request: ModelRequest) -> str:
    """A deterministic JSON rendering of a request: the fake's stand-in for a raw request."""
    body: dict[str, object] = {
        "model": request.model,
        "messages": [_wire_message(message) for message in request.messages],
    }
    if request.functions:
        body["tools"] = [
            {"name": f.name, "description": f.description, "parameters": dict(f.parameters)}
            for f in request.functions
        ]
    for key in ("temperature", "reasoning_effort", "max_output_tokens", "seed"):
        value = getattr(request, key)
        if value is not None:
            body[key] = value
    if request.stop:
        body["stop"] = list(request.stop)
    return json.dumps(body, ensure_ascii=False)


def _wire_message(message: Message) -> dict[str, object]:
    match message:
        case SystemMessage(content=content):
            return {"role": "system", "content": content}
        case UserMessage(content=content):
            return {"role": "user", "content": content}
        case AssistantMessage(content=content, tool_calls=calls):
            return {
                "role": "assistant",
                "content": content,
                "tool_calls": [_wire_call(call) for call in calls],
            }
        case ToolResultMessage(call_id=call_id, content=content):
            return {"role": "tool", "tool_call_id": call_id, "content": content}


def _wire_call(call: ToolCall) -> dict[str, str]:
    return {"id": call.id, "name": call.name, "arguments": call.arguments}


def _response(request: ModelRequest, reply: Reply) -> ModelResponse:
    """The reply as the Foundry client returns it; its raw response is a chat-completions body, as
    a Provider sends it, so the Model's words are read from it as from a real one (#210)."""
    finish_reason = reply.finish_reason or ("tool_calls" if reply.tool_calls else "stop")
    message: dict[str, object] = {
        "role": "assistant",
        "content": reply.content,
        "reasoning_content": reply.reasoning_content,
    }
    if reply.tool_calls:
        message["tool_calls"] = [
            {
                "id": call.id,
                "type": "function",
                "function": {"name": call.name, "arguments": call.arguments},
            }
            for call in reply.tool_calls
        ]
    raw_response = json.dumps(
        {
            "choices": [{"index": 0, "message": message, "finish_reason": finish_reason}],
            "usage": {
                "prompt_tokens": reply.input_tokens,
                "completion_tokens": reply.output_tokens,
                "completion_tokens_details": {"reasoning_tokens": reply.reasoning_tokens},
            },
        },
        ensure_ascii=False,
    )
    return ModelResponse(
        content=reply.content,
        tool_calls=reply.tool_calls,
        finish_reason=finish_reason,
        usage=TokenUsage(reply.input_tokens, reply.output_tokens, reply.reasoning_tokens),
        latency_ms=5,
        raw_request=wire_request(request),
        raw_response=raw_response,
        retries=len(reply.transient_failures),
        reasoning_content=reply.reasoning_content,
        transient_failures=reply.transient_failures,
    )


class FakeClock:
    """A monotonic clock that moves only when something sleeps on it."""

    def __init__(self) -> None:
        self.now = 0.0
        self.slept: list[float] = []

    def __call__(self) -> float:
        return self.now

    async def sleep(self, seconds: float) -> None:
        self.slept.append(seconds)
        self.now += seconds


class FakeReferee:
    """A ``Referee`` that answers from scripted lines per position (by FEN) and records each search.

    An unscripted position fails the test: the code under test searched a position it should not.
    """

    ENGINE = "FakeFish 1"

    def __init__(self, lines_by_fen: Mapping[str, tuple[EngineLine, ...]]) -> None:
        self._lines = dict(lines_by_fen)
        self.analysed: list[tuple[str, RefereeSettings]] = []

    @property
    def engine(self) -> str:
        return self.ENGINE

    async def analyse(
        self, board: chess.Board, settings: RefereeSettings
    ) -> tuple[EngineLine, ...]:
        fen = board.fen()
        self.analysed.append((fen, settings))
        if fen not in self._lines:
            raise ScriptExhausted(f"no scripted Referee lines for {fen}")
        return self._lines[fen]
