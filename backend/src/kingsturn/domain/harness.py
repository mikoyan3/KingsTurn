"""Harness versions and Agents: the configuration an Agent plays under (ADR-0006, ADR-0010)."""

import re
from dataclasses import dataclass
from enum import StrEnum
from string import Formatter
from typing import Literal
from uuid import UUID

ReasoningEffort = Literal["low", "medium", "high"]


class ToolCallProtocol(StrEnum):
    """How an Agent asks for a Tool (ADR-0007)."""

    NATIVE = "native"
    TEXT = "text"


@dataclass(frozen=True)
class TurnBudget:
    """The limits every Turn runs under (ADR-0010). A count reaching its limit forfeits the Turn.

    ``max_output_tokens`` is sent to the Provider with every model call; a reply cut off there is a
    model call without an action, not a Forfeit.
    """

    max_model_calls: int = 15
    max_output_tokens: int = 8000
    max_illegal_move_attempts: int = 3
    max_malformed_tool_calls: int = 3
    max_note_chars: int = 500


@dataclass(frozen=True)
class HarnessVersion:
    """One frozen snapshot of a Harness. Never edited once a Game has used it."""

    id: UUID
    name: str
    system_prompt: str
    turn_message_template: str
    no_tool_call_reminder: str
    tool_set: str
    """The preset its Tools equalled when it was made, or ``custom`` (ADR-0036)."""
    tools: tuple[str, ...]
    """The Tools it offers, in the order the Model is offered them."""
    tool_call_protocol: ToolCallProtocol
    temperature: float | None
    reasoning_effort: ReasoningEffort | None
    turn_budget: TurnBudget
    explanation_sentence_version: int | None = None
    """The Explanation sentence it adds to the system prompt (#222); ``None``: it asks for none."""


EXPLANATION_SENTENCES = {
    1: "With each move, write one or two sentences explaining why you chose it.",
}
"""The Explanation sentences by version (#222, research design §29, experiments.md). A new
wording is a new version; a stored one never changes. Every Model gets the same sentence."""


def system_prompt_of(version: HarnessVersion) -> str:
    """The Harness version's system prompt as it is sent: with its Explanation sentence, if it
    asks for one, on its own line after it. Without the setting it is the stored prompt, byte for
    byte."""
    if version.explanation_sentence_version is None:
        return version.system_prompt
    sentence = EXPLANATION_SENTENCES[version.explanation_sentence_version]
    return f"{version.system_prompt}\n{sentence}"


@dataclass(frozen=True)
class Agent:
    """A Model plus a Harness version: the unit that plays and is compared."""

    id: UUID
    name: str
    model: str
    harness: HarnessVersion


MAX_HARNESS_VERSION_NAME_CHARS = 200
"""The longest name of a Harness version (the stored column's length)."""
MAX_AGENT_NAME_CHARS = 200
"""The longest Agent name (the stored column's length)."""


def agent_name(model: str, harness_version_name: str) -> str | None:
    """The name an Agent is given when an Experiment creates it (#30): ``<model> · <version>``.

    ``None`` when that name would be longer than ``MAX_AGENT_NAME_CHARS``: a Harness version name
    may itself be that long, so such a pair cannot have an Agent.
    """
    name = f"{model} · {harness_version_name}"
    return name if len(name) <= MAX_AGENT_NAME_CHARS else None


@dataclass(frozen=True)
class TurnSituation:
    """What a Turn message tells the Agent about the position before it calls any Tool."""

    fen: str
    side_to_move: str
    move_number: int
    opponent_last_move: str | None
    note: str | None = None
    """The Note the Agent's previous Turn left, if it wrote one (#23)."""


NOTE_HEADING = "Your note from your previous turn:"


class TurnMessageTemplateError(Exception):
    """The Turn message template cannot be rendered; the message says why.

    Preview refuses a draft with this reason, and the Game runner aborts the Turn with it, so a
    template is judged the same way before it is stored and when a Game plays it.
    """


_ENDLESS_WIDTH = re.compile(r"\d{4}")
"""Four digits in a placeholder's format spec: a width or precision over 999, which ``str.format``
would fill with that many characters (#348)."""


def render_turn_message(template: str, situation: TurnSituation) -> str:
    """The Turn message for ``situation``: a pure function of the template and the position.

    Placeholders: ``{fen}``, ``{side_to_move}``, ``{move_number}``, ``{opponent_last_move}``.
    A Note, if there is one, follows the rendered template after a blank line under
    ``NOTE_HEADING``; its wording is part of the ``+memory`` layer's version (experiments.md).

    Raises ``TurnMessageTemplateError`` for a template ``str.format`` cannot render, or one that
    would make the message endless.
    """
    try:
        if any(_ENDLESS_WIDTH.search(spec or "") for _, _, spec, _ in Formatter().parse(template)):
            raise TurnMessageTemplateError(
                "The Turn message template pads or cuts a placeholder to more than 999 characters."
            )
        message = template.format(
            fen=situation.fen,
            side_to_move=situation.side_to_move,
            move_number=situation.move_number,
            opponent_last_move=situation.opponent_last_move or "none",
        )
    except KeyError as error:
        raise TurnMessageTemplateError(
            f"The Turn message template has an unknown placeholder: {{{error.args[0]}}}"
        ) from error
    # What str.format raises for a malformed field, an index, an attribute or a format spec.
    except (IndexError, ValueError, AttributeError, TypeError) as error:
        raise TurnMessageTemplateError(
            f"The Turn message template cannot be rendered: {error}"
        ) from error
    if situation.note is None:
        return message
    return f"{message}\n\n{NOTE_HEADING}\n{situation.note}"
