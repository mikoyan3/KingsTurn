"""The Model's words in a stored raw response: its reply text and its reasoning text (#210).

A raw response is the chat-completions body the Provider sent (``foundry.py``), stored as it came.
The read side of the Game repository reads the words from it each time a Game is read, so no column
holds them and Games played before the API served them have them too.

Only the first choice is read, as the Foundry client reads it: ``message.content`` is the reply
text and ``message.reasoning_content`` the reasoning text a reasoning Model returns by itself.
Under the ``text`` Tool-call protocol the reply text is only the words before the tool call block:
the block is the tool call, served as one, and what follows it was cut off (ADR-0007).

Reading is lenient where receiving is strict: a body that is not a readable chat completion
(an error body, a gateway page, a value of the wrong type) has no text, never an error, so one odd
stored response cannot stop a Game from being read.
"""

import json
from dataclasses import dataclass

from kingsturn.domain.harness import ToolCallProtocol
from kingsturn.domain.text_tool_calls import words_before_block


@dataclass(frozen=True)
class ReplyTexts:
    """The words of one model call; ``None`` where the Model returned none (or only whitespace)."""

    reply: str | None
    reasoning: str | None


NO_TEXT = ReplyTexts(reply=None, reasoning=None)


def reply_texts(raw_response: str, protocol: ToolCallProtocol) -> ReplyTexts:
    """The reply text and reasoning text of a stored chat-completions body, for an Agent that asks
    for its Tools by ``protocol``."""
    try:
        body = json.loads(raw_response)
    except (ValueError, RecursionError):
        return NO_TEXT
    message = _first_message(body)
    if message is None:
        return NO_TEXT
    content = message.get("content")
    if protocol is ToolCallProtocol.TEXT and isinstance(content, str):
        content = words_before_block(content)
    return ReplyTexts(
        reply=_text(content),
        reasoning=_text(message.get("reasoning_content")),
    )


def _first_message(body: object) -> dict[str, object] | None:
    if not isinstance(body, dict):
        return None
    choices = body.get("choices")
    if not isinstance(choices, list) or not choices or not isinstance(choices[0], dict):
        return None
    message = choices[0].get("message")
    return message if isinstance(message, dict) else None


def _text(value: object) -> str | None:
    return value.strip() if isinstance(value, str) and value.strip() else None
