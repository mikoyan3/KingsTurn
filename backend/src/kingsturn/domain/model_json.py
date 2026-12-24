"""Reading JSON that a Model wrote: its value, or one refusal whatever is wrong with it (#350)."""

import json
from collections.abc import Callable

MAX_ARGUMENT_NESTING = 99
"""The deepest a tool call's arguments may nest, their own object included. From 100 levels on the
MCP library fails on the call instead of refusing it, which aborted the Game (#350)."""


class UnusableJson(Exception):
    """The text is not JSON, or JSON that KingsTurn cannot use."""


def read_model_json(
    text: str,
    *,
    max_nesting: int = MAX_ARGUMENT_NESTING,
    object_pairs_hook: Callable[[list[tuple[str, object]]], object] | None = None,
) -> object:
    """The value of ``text``; ``object_pairs_hook`` is that of ``json.loads``, and its own
    exceptions pass through.

    Raises ``UnusableJson`` for text that is not JSON, and for three things that ``json`` reads or
    fails on in another way: an integer of thousands of digits, objects and lists inside each other
    on more than ``max_nesting`` levels (how many Python itself can read depends on the platform),
    and half of a surrogate pair (``"\\ud83d"`` alone), which is no text that could be sent or
    stored.
    """
    try:
        value: object = json.loads(text, object_pairs_hook=object_pairs_hook)
        if _is_nested_deeper_than(max_nesting, value):
            raise UnusableJson(f"nested deeper than {max_nesting} levels")
        json.dumps(value, ensure_ascii=False).encode()  # fails on half a surrogate pair
    except (ValueError, RecursionError) as error:
        raise UnusableJson(f"{type(error).__name__}: {error}") from error
    return value


def _is_nested_deeper_than(levels: int, value: object) -> bool:
    level = [value]
    for _ in range(levels):
        level = [child for parent in level for child in _children(parent)]
    return any(isinstance(node, dict | list) for node in level)


def _children(node: object) -> list[object]:
    match node:
        case dict():
            return list(node.values())
        case list():
            return node
        case _:
            return []
