"""The Model's words in a stored raw response (#210): its reply text and its reasoning text.

They are read from the raw response each time a Game is read, so Games played before the API
served them have them too. Real recordings of Foundry replies (``fixtures/foundry``) are the cases;
anything that is not a readable chat completion gives no text rather than an error.
"""

import json
from pathlib import Path

import pytest

from kingsturn.adapters.providers.reply_texts import ReplyTexts, reply_texts
from kingsturn.domain.harness import ToolCallProtocol

FIXTURES = Path(__file__).parent / "fixtures" / "foundry"


def recorded(name: str) -> str:
    return (FIXTURES / name).read_text(encoding="utf-8")


def completion(message: object) -> str:
    return json.dumps({"choices": [{"message": message, "finish_reason": "stop"}]})


def test_a_plain_reply_has_its_text_and_no_reasoning() -> None:
    raw = recorded("gpt-4.1-mini-plain.json")
    content = json.loads(raw)["choices"][0]["message"]["content"]

    assert reply_texts(raw, ToolCallProtocol.NATIVE) == ReplyTexts(reply=content, reasoning=None)


def test_a_reasoning_models_tool_call_has_its_reasoning_and_no_empty_reply() -> None:
    """gpt-oss sends ``"content": ""`` beside its tool call: an empty reply is no reply."""
    raw = recorded("gpt-oss-120b-tool-call.json")

    texts = reply_texts(raw, ToolCallProtocol.NATIVE)

    assert texts.reply is None
    assert texts.reasoning is not None
    assert texts.reasoning.startswith("We have starting position.")


def test_both_texts_are_read_from_the_first_choice() -> None:
    raw = completion({"content": "I play e4.", "reasoning_content": "The centre matters."})

    assert reply_texts(raw, ToolCallProtocol.NATIVE) == ReplyTexts(
        reply="I play e4.", reasoning="The centre matters."
    )


@pytest.mark.parametrize(
    ("content", "reply"),
    [
        (
            'I like the centre.\n<tool_call>\n{"name": "get_board", "arguments": {}}\n',
            "I like the centre.",
        ),
        ('<tool_call>\n{"name": "get_board", "arguments": {}}\n', None),
        ('<tool_call>\n{"name": "get_board"}\n</tool_call>\nCut off.', None),
        ("No block, just words.", "No block, just words."),
    ],
)
def test_under_the_text_protocol_the_reply_is_the_words_before_the_tool_call_block(
    content: str, reply: str | None
) -> None:
    """The block is the tool call, shown as a step; text after it was cut off and never used."""
    raw = completion({"content": content})

    assert reply_texts(raw, ToolCallProtocol.TEXT).reply == reply


def test_under_the_native_protocol_the_reply_is_kept_whole() -> None:
    content = "I write <tool_call> as plain text."

    assert reply_texts(completion({"content": content}), ToolCallProtocol.NATIVE).reply == content


@pytest.mark.parametrize("blank", ["", "  \n\t "])
def test_blank_text_is_no_text(blank: str) -> None:
    raw = completion({"content": blank, "reasoning_content": blank})

    assert reply_texts(raw, ToolCallProtocol.NATIVE) == ReplyTexts(reply=None, reasoning=None)


@pytest.mark.parametrize(
    "raw",
    [
        "",
        "not JSON at all",
        '{"error": {"code": "429"}}',
        "[1, 2]",
        '{"choices": []}',
        '{"choices": "e4"}',
        '{"choices": [null]}',
        '{"choices": [{"message": null}]}',
        '{"choices": [{"message": {"content": 5, "reasoning_content": ["x"]}}]}',
    ],
)
def test_an_unreadable_raw_response_has_no_text_and_raises_nothing(raw: str) -> None:
    assert reply_texts(raw, ToolCallProtocol.NATIVE) == ReplyTexts(reply=None, reasoning=None)
