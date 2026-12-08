"""The ``ToolServer`` port: how the Agent loop reaches the Tools of a Turn (ADR-0012).

The loop only sees function definitions and Tool call outcomes. The adapter serves the Turn's
Tools from the KingsTurn MCP server and is the only code that knows MCP. The port depends on the
``Toolbox`` abstraction, not on the Turn's concrete Tools.
"""

from collections.abc import Mapping
from contextlib import AbstractAsyncContextManager
from dataclasses import dataclass
from typing import Any, Final, Protocol

from kingsturn.application.ports.model_client import FunctionDefinition
from kingsturn.application.tool_call_outcome import ToolCallOutcome

# The Tool names the Model sees, one per ``Toolbox`` method. Part of the Tool set's version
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


@dataclass(frozen=True)
class ServerRefusal:
    """The server refused the call itself (e.g. a missing argument); no Tool ran."""

    content: str


class Toolbox(Protocol):
    """The Tools of one Turn, as a ``ToolServer`` serves them. Each Tool returns its outcome."""

    def submit_move(self, move: str) -> ToolCallOutcome:
        """Submit a move; a legal one ends the Turn."""
        ...

    def get_board(self) -> ToolCallOutcome:
        """The board as a labelled diagram."""
        ...

    def get_legal_moves(self, square: str = "") -> ToolCallOutcome:
        """The legal moves in SAN, or only those from ``square``."""
        ...

    def get_move_history(self) -> ToolCallOutcome:
        """The moves played so far, in SAN."""
        ...

    def get_game_state(self) -> ToolCallOutcome:
        """Check, castling rights, repetitions and material of the position."""
        ...

    def try_move(self, move: str) -> ToolCallOutcome:
        """The position after ``move``, without playing it."""
        ...

    def get_square_info(self, square: str) -> ToolCallOutcome:
        """The attackers and defenders of ``square``."""
        ...

    def write_note(self, text: str) -> ToolCallOutcome:
        """Leave a Note for the Agent's next Turn."""
        ...

    def lookup_opening(self) -> ToolCallOutcome:
        """The position's opening name and book moves, or that it is not in the book."""
        ...


class ToolSession(Protocol):
    """The Tools of one Turn, open for calls."""

    @property
    def functions(self) -> tuple[FunctionDefinition, ...]:
        """The Tools offered to the Model, as native function definitions."""
        ...

    async def call(
        self, name: str, arguments: Mapping[str, Any]
    ) -> ToolCallOutcome | ServerRefusal:
        """Run one Tool and return its outcome, or the refusal if the server refused the call."""
        ...


class ToolServer(Protocol):
    """Opens a session over ``tools`` exposing the Tools of ``tool_set``."""

    def open(self, tools: Toolbox, tool_set: str) -> AbstractAsyncContextManager[ToolSession]:
        """A session for one Turn; closed when the Turn ends."""
        ...
