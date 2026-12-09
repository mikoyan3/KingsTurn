"""JSON values as the ports carry them: Tool arguments and Tool parameter schemas.

The read-only ``Sequence`` and ``Mapping`` make the type covariant, so a ``dict[str, str]`` is a
``JsonObject`` without a cast.
"""

from collections.abc import Mapping, Sequence

type JsonValue = str | int | float | bool | Sequence[JsonValue] | Mapping[str, JsonValue] | None
"""Any value ``json.loads`` can return."""

type JsonObject = Mapping[str, JsonValue]
"""A JSON object, such as a Tool call's arguments or a function's parameter schema."""
