"""The ``ToolServer`` port: how the Agent loop reaches the Tools of a Turn (ADR-0012).

The loop only sees function definitions and Tool call outcomes. The adapter serves the Turn's
Tools from the KingsTurn MCP server and is the only code that knows MCP. The port depends on the
``TurnTools`` abstraction, not on the Turn's concrete Tools.
"""

from collections.abc import Sequence
from contextlib import AbstractAsyncContextManager
from dataclasses import dataclass
from typing import Protocol

from kingsturn.application.ports.json_value import JsonObject
from kingsturn.application.ports.model_client import FunctionDefinition
from kingsturn.application.tool_call_outcome import ToolCallOutcome
from kingsturn.domain.opening_book import OpeningBook


@dataclass(frozen=True)
class ServerRefusal:
    """The server refused the call itself (e.g. a missing argument), or the Tool crashed.

    ``content`` is the server's own text. It is for a developer: the Model never reads it (#390).
    """

    content: str


class TurnTools(Protocol):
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

    def lookup_opening(self, book: OpeningBook) -> ToolCallOutcome:
        """The position's opening name and book moves in ``book``, or that it is not in it.

        The ``ToolServer`` passes the book it was given at the edge; the Model passes nothing.
        """
        ...


class ToolSession(Protocol):
    """The Tools of one Turn, open for calls."""

    @property
    def functions(self) -> tuple[FunctionDefinition, ...]:
        """The Tools offered to the Model, as native function definitions."""
        ...

    async def call(self, name: str, arguments: JsonObject) -> ToolCallOutcome | ServerRefusal:
        """Run one Tool and return its outcome, or a ``ServerRefusal`` if the server refused the
        call or the Tool crashed."""
        ...


class ToolServer(Protocol):
    """Names the Tools it serves, and opens a session over a Turn's Tools for some of them."""

    @property
    def tool_names(self) -> tuple[str, ...]:
        """Every Tool ``open`` accepts, in the fixed order a Model is offered them."""
        ...

    def open(
        self, tools: TurnTools, names: Sequence[str]
    ) -> AbstractAsyncContextManager[ToolSession]:
        """A session for one Turn over ``tools``, exposing the Tools in ``names`` in that order;
        closed when the Turn ends.

        Raises ``ValueError``, on entering it, for a name that is not in ``tool_names``.
        """
        ...
