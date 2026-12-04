"""The ``ToolServer`` port: how the Agent loop reaches the Tools of a Turn (ADR-0012).

The loop only sees function definitions and text results. The adapter serves the Turn's Tools
from the KingsTurn MCP server and is the only code that knows MCP.
"""

from collections.abc import Mapping
from contextlib import AbstractAsyncContextManager
from dataclasses import dataclass
from typing import Any, Protocol

from kingsturn.application.ports.model_client import FunctionDefinition
from kingsturn.application.turn_tools import TurnTools


@dataclass(frozen=True)
class ToolResult:
    """What a Tool returned. ``is_error`` is set when the server refused the call itself."""

    content: str
    is_error: bool


class ToolSession(Protocol):
    """The Tools of one Turn, open for calls."""

    @property
    def functions(self) -> tuple[FunctionDefinition, ...]:
        """The Tools offered to the Model, as native function definitions."""
        ...

    async def call(self, name: str, arguments: Mapping[str, Any]) -> ToolResult:
        """Run one Tool."""
        ...


class ToolServer(Protocol):
    """Opens a session over ``tools`` exposing the Tools of ``tool_set``."""

    def open(self, tools: TurnTools, tool_set: str) -> AbstractAsyncContextManager[ToolSession]:
        """A session for one Turn; closed when the Turn ends."""
        ...
