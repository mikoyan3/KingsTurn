"""The Tools a Harness version offers: their names, their order, and the presets (ADR-0036).

A Harness version holds its Tools as a list in the Tool server's fixed order. The named Tool sets of
ADR-0009 are presets: a choice equal to one keeps its name, any other choice is ``custom``. The
Tools themselves (descriptions, arguments, result texts) live outside the domain.
"""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Final

# The Tool names the Model sees, one per ``TurnTools`` method. Part of the Tool set's version
# (docs/thesis/experiments.md): renaming one changes what every Agent is offered.
SUBMIT_MOVE: Final = "submit_move"
GET_BOARD: Final = "get_board"
GET_LEGAL_MOVES: Final = "get_legal_moves"
GET_MOVE_HISTORY: Final = "get_move_history"
GET_GAME_STATE: Final = "get_game_state"
TRY_MOVE: Final = "try_move"
GET_SQUARE_INFO: Final = "get_square_info"
WRITE_NOTE: Final = "write_note"
LOOKUP_OPENING: Final = "lookup_opening"

_CORE = (SUBMIT_MOVE,)
_OBSERVE = (*_CORE, GET_BOARD, GET_LEGAL_MOVES, GET_MOVE_HISTORY, GET_GAME_STATE)
_CALCULATE = (*_OBSERVE, TRY_MOVE, GET_SQUARE_INFO)
_BASE_SETS = {"bare": _CORE, "observe": _OBSERVE, "calculate": _CALCULATE}
_OPTIONAL_LAYERS = {
    "": (),
    "+memory": (WRITE_NOTE,),
    "+book": (LOOKUP_OPENING,),
    "+memory+book": (WRITE_NOTE, LOOKUP_OPENING),
}

TOOL_PRESETS: Final[Mapping[str, tuple[str, ...]]] = {
    f"{name}{suffix}": (*tools, *layer)
    for name, tools in _BASE_SETS.items()
    for suffix, layer in _OPTIONAL_LAYERS.items()
}
"""Every preset's Tools, in ladder order: each base set alone, and with the optional layers."""

TOOL_ORDER: Final = (*_CALCULATE, WRITE_NOTE, LOOKUP_OPENING)
"""Every KingsTurn Tool in the fixed order a Model is offered them."""

CUSTOM_TOOL_SET: Final = "custom"
"""The Tool set name of a choice that equals no preset."""


class InvalidToolChoice(ValueError):  # noqa: N818 - domain wording
    """No Agent could play with this choice of Tools; the message says why."""


@dataclass(frozen=True)
class ToolChoice:
    """The Tools of a Harness version, and the preset they equal (or ``custom``)."""

    tools: tuple[str, ...]
    tool_set: str


def choose_tools(chosen: Sequence[str], served: Sequence[str]) -> ToolChoice:
    """``chosen`` in the order of ``served``, the Tools the Tool server has.

    Raises ``InvalidToolChoice`` for an unknown Tool, a repeated one, or no ``submit_move``.
    """
    for index, tool in enumerate(chosen):
        if tool not in served:
            raise InvalidToolChoice(f"Unknown Tool: {tool}. The Tools are {', '.join(served)}.")
        if tool in chosen[:index]:
            raise InvalidToolChoice(f"The Tool {tool} is listed more than once.")
    if SUBMIT_MOVE not in chosen:
        raise InvalidToolChoice(
            f"A Harness version must offer {SUBMIT_MOVE}: without it an Agent cannot play."
        )
    tools = tuple(tool for tool in served if tool in chosen)
    names = (name for name, preset in TOOL_PRESETS.items() if preset == tools)
    return ToolChoice(tools, next(names, CUSTOM_TOOL_SET))
