"""Making a new Harness version from an existing one (#28, product design §7, ADR-0006).

A stored version never changes. "New version from this" sends the whole changed configuration with
a "what changed and why" note; it is stored as a new version linked to the one it came from.

Preview renders exactly what a Model would receive for a sample position: the system prompt (under
``text``, followed by the protocol and the Tools, as the Agent loop builds it) and the Turn message.
A draft is stored only if it can be previewed, so a version that could never be played (an unknown
Tool, a template that does not render) is refused before it exists.
"""

from collections.abc import Sequence
from dataclasses import dataclass, replace
from uuid import UUID, uuid4

import chess
from anyio import to_thread

from kingsturn.application.ports.clock import Clock
from kingsturn.application.ports.harness_versions import (
    HarnessVersionEntry,
    HarnessVersionRepository,
)
from kingsturn.application.ports.tools import ToolServer
from kingsturn.application.text_protocol import text_system_prompt
from kingsturn.application.turn_tools import BoardTurnTools
from kingsturn.domain.harness import (
    HarnessVersion,
    ToolCallProtocol,
    TurnBudget,
    TurnMessageTemplateError,
    TurnSituation,
    refuse_formatted_placeholders,
    render_turn_message,
    system_prompt_of,
)
from kingsturn.domain.sides import side_name
from kingsturn.domain.tools import (
    TOOL_PRESETS,
    WRITE_NOTE,
    InvalidToolChoice,
    ToolChoice,
    choose_tools,
)

BARE = "bare"

SAMPLE_MOVES = ("e4", "e5", "Nf3")
"""The preview's sample position: after 1. e4 e5 2. Nf3, Black to move."""
SAMPLE_NOTE = "Plan: develop the kingside and castle."
"""The Note shown in the preview when the Tools let the Agent write one (``write_note``)."""


STARTING_NAME = "new-setup-v1"
"""The name a Harness version built from zero starts with; the researcher renames it."""
STARTING_SYSTEM_PROMPT = (
    "You are playing a game of chess.\n"
    "On each turn you are told the position. Choose one legal move and submit it."
)
"""A short neutral system prompt for a Harness version built from zero (research design §33.20):
it says what the game is and what to do, and no strategy. Under ``text`` the protocol and Tools
follow it."""
STARTING_TURN_MESSAGE_TEMPLATE = (
    "Position (FEN): {fen}\n"
    "You play {side_to_move}. It is move {move_number}.\n"
    "Your opponent's last move: {opponent_last_move}."
)
"""The standard Turn message template, with its four placeholders."""
STARTING_NO_TOOL_CALL_REMINDER = (
    "You did not call a tool. Submit your move with the submit_move tool."
)


def starting_values() -> HarnessVersion:
    """What a Harness version built from zero starts with (research design §33.20): the neutral
    prompt, the standard template, the ``text`` protocol (ADR-0037), the "Move only" Tools
    (``bare``), no Explanation, the provider's default temperature and the default Turn budget. Its
    id is a fresh one; only its fields matter."""
    return HarnessVersion(
        id=uuid4(),
        name=STARTING_NAME,
        system_prompt=STARTING_SYSTEM_PROMPT,
        turn_message_template=STARTING_TURN_MESSAGE_TEMPLATE,
        no_tool_call_reminder=STARTING_NO_TOOL_CALL_REMINDER,
        tool_set=BARE,
        tools=TOOL_PRESETS[BARE],
        tool_call_protocol=ToolCallProtocol.TEXT,
        temperature=None,
        reasoning_effort=None,
        turn_budget=TurnBudget(),
    )


class InvalidHarnessVersion(Exception):
    """The draft cannot be stored as a Harness version; the message says why."""


class UnknownHarnessVersion(Exception):
    """There is no Harness version with this id."""


@dataclass(frozen=True)
class HarnessPreview:
    """What a Model would receive in the sample position under a Harness version.

    ``function_names`` are the Tools sent as native function definitions (none under ``text``,
    where they are described in the system prompt instead).
    """

    fen: str
    system_prompt: str
    turn_message: str
    function_names: tuple[str, ...]


def sample_board() -> chess.Board:
    board = chess.Board()
    for san in SAMPLE_MOVES:
        board.push_san(san)
    return board


def tools_of_draft(chosen: Sequence[str], tool_server: ToolServer) -> ToolChoice:
    """A draft's Tools as a version stores them. Raises ``InvalidHarnessVersion``."""
    try:
        return choose_tools(chosen, tool_server.tool_names)
    except InvalidToolChoice as error:
        raise InvalidHarnessVersion(str(error)) from error


async def preview_harness_version(draft: HarnessVersion, tool_server: ToolServer) -> HarnessPreview:
    """The exact prompts of ``draft`` in the sample position. Raises ``InvalidHarnessVersion``."""
    board = sample_board()
    try:
        async with tool_server.open(BoardTurnTools(board), draft.tools) as session:
            functions = session.functions
    except ValueError as error:  # the Tool server has no such Tool
        raise InvalidHarnessVersion(str(error)) from error
    names = tuple(function.name for function in functions)
    situation = TurnSituation(
        fen=board.fen(),
        side_to_move=side_name(board.turn),
        move_number=board.fullmove_number,
        opponent_last_move=SAMPLE_MOVES[-1],
        note=SAMPLE_NOTE if WRITE_NOTE in names else None,
    )
    turn_message = _render(draft.turn_message_template, situation)
    if draft.tool_call_protocol is ToolCallProtocol.TEXT:
        return HarnessPreview(
            board.fen(), text_system_prompt(system_prompt_of(draft), functions), turn_message, ()
        )
    return HarnessPreview(board.fen(), system_prompt_of(draft), turn_message, names)


def _render(template: str, situation: TurnSituation) -> str:
    try:
        refuse_formatted_placeholders(template)
        return render_turn_message(template, situation)
    except TurnMessageTemplateError as error:
        raise InvalidHarnessVersion(str(error)) from error


async def create_harness_version(
    versions: HarnessVersionRepository,
    tool_server: ToolServer,
    draft: HarnessVersion,
    *,
    based_on_id: UUID | None,
    change_note: str,
    now: Clock,
) -> HarnessVersionEntry:
    """Store ``draft`` as a new version made from ``based_on_id``, under a fresh id. Without
    ``based_on_id`` it is built from zero (research design §33.20): the root of a new lineage,
    still with its note.

    Raises ``InvalidHarnessVersion`` without a change note or if the draft cannot be previewed,
    ``UnknownHarnessVersion`` if ``based_on_id`` names no version, and the repository's
    ``HarnessVersionNameTaken``.

    The repository is synchronous, so it is called in a worker thread: the event loop, which the
    Game worker shares, is never blocked by the database (#148).
    """
    note = change_note.strip()
    if not note:
        raise InvalidHarnessVersion("A new Harness version needs a note on what changed and why.")
    await preview_harness_version(draft, tool_server)
    if (
        based_on_id is not None
        and await to_thread.run_sync(versions.get_harness_version, based_on_id) is None
    ):
        raise UnknownHarnessVersion(f"No Harness version {based_on_id}")
    entry = HarnessVersionEntry(
        version=replace(draft, id=uuid4()),
        based_on_id=based_on_id,
        change_note=note,
        created_at=now(),
    )
    await to_thread.run_sync(versions.add_harness_version, entry)
    return entry
