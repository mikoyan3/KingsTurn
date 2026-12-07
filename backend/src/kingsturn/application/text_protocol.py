"""What the Model is told under the ``text`` Tool-call protocol, version 1 (#24, ADR-0007).

Under ``text`` no function definitions are sent. The Tools from the MCP server's list are
described after the Harness version's system prompt instead, and each tool result is sent back as a
user message between ``<tool_result>`` tags. The exact wording is part of the protocol's version
(docs/thesis/experiments.md); the block format itself is read by ``domain/text_tool_calls.py``.
"""

import json
from collections.abc import Iterable

from kingsturn.application.ports.model_client import FunctionDefinition
from kingsturn.domain.text_tool_calls import CLOSE_TAG, OPEN_TAG

STOP_SEQUENCES = (CLOSE_TAG,)

INSTRUCTIONS = (
    "You call tools by writing a tool call block: a JSON object with the tool's name and its "
    f"arguments, between {OPEN_TAG} and {CLOSE_TAG} tags, like this:\n"
    f"{OPEN_TAG}\n"
    '{"name": "tool_name", "arguments": {"argument_name": "value"}}\n'
    f"{CLOSE_TAG}\n"
    "Write at most one tool call block per reply and nothing after it: your reply ends at "
    f"{CLOSE_TAG}. You may write text before the block. The tool's result is sent back to you "
    "between <tool_result> and </tool_result> tags."
)


def text_system_prompt(system_prompt: str, functions: Iterable[FunctionDefinition]) -> str:
    """The Harness version's system prompt followed by the protocol and the offered Tools."""
    tools = "\n\n".join(
        f"{function.name}: {function.description}\n"
        f"Arguments (JSON schema): {json.dumps(dict(function.parameters))}"
        for function in functions
    )
    return f"{system_prompt}\n\n{INSTRUCTIONS}\n\nAvailable tools:\n\n{tools}"


def tool_result_message(result: str) -> str:
    """A tool result as the user message that answers a tool call block."""
    return f"<tool_result>\n{result}\n</tool_result>"
