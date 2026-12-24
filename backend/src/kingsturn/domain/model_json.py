"""Reading JSON that a Model wrote: its value, or one refusal whatever is wrong with it (#350)."""

import json
from collections.abc import Callable

MAX_NESTING = 64
"""How deep the objects and lists of a value may nest. No Tool takes a nested argument, and from 100
levels on the MCP library fails on the call instead of refusing it."""


class UnusableJson(Exception):
    """The text is not JSON, or JSON that KingsTurn cannot use."""


def read_model_json(
    text: str, *, object_pairs_hook: Callable[[list[tuple[str, object]]], object] | None = None
) -> object:
    """The value of ``text``; ``object_pairs_hook`` is that of ``json.loads``, and its own
    exceptions pass through.

    Raises ``UnusableJson`` for text that is not JSON, and for three things that ``json`` reads or
    fails on in another way: an integer of thousands of digits, nesting deeper than ``MAX_NESTING``,
    and half of a surrogate pair (``"\\ud83d"`` alone), which is no text that could be sent or
    stored.
    """
    try:
        value: object = json.loads(text, object_pairs_hook=object_pairs_hook)
        if _is_nested_deeper_than(MAX_NESTING, value):
            raise UnusableJson(f"nested deeper than {MAX_NESTING} levels")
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
