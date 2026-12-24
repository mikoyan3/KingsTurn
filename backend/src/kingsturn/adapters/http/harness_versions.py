"""Harness versions: list, read, make a new version from an existing one or from zero, preview,
diff, export.

A stored Harness version never changes (ADR-0006): there is no update or delete. A change is a new
version made from an existing one, with a required "what changed and why" note (#28). A version
built from zero starts from served starting values and is the root of a new lineage (#261).

Longer than ~300 lines on purpose: it is every route of one resource with the request and response
models only they use, and ``HarnessVersionEntryResponse`` ties the parts together.
"""

import re
from datetime import datetime
from typing import Annotated, Literal, get_args
from uuid import UUID, uuid4

from fastapi import APIRouter, Request, Response, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, StringConstraints

from kingsturn.adapters.http import problems
from kingsturn.adapters.http.dependencies import ClockDep, HarnessVersionsDep, ToolServerDep
from kingsturn.adapters.http.game_responses import HarnessVersionResponse, TurnBudgetResponse
from kingsturn.adapters.http.pages import CursorQuery, LimitQuery, fetch_size, page
from kingsturn.adapters.http.problems import problem_responses
from kingsturn.adapters.http.storable_text import WITHOUT_NUL
from kingsturn.application.harness_versions import (
    UnknownHarnessVersion,
    create_harness_version,
    preview_harness_version,
    starting_values,
    tools_of_draft,
)
from kingsturn.application.ports.harness_versions import (
    HarnessVersionEntry,
    HarnessVersionRepository,
)
from kingsturn.application.ports.tools import ToolServer
from kingsturn.domain.harness import (
    EXPLANATION_SENTENCES,
    MAX_HARNESS_VERSION_NAME_CHARS,
    HarnessVersion,
    ReasoningEffort,
    ToolCallProtocol,
    TurnBudget,
)
from kingsturn.domain.harness_diff import DiffKind, compare

# Not a ``type`` statement: ``get_args`` reads it, and Pydantic would publish it as a named schema.
_ExportFormat = Literal["kingsturn.harness-version/3"]
HARNESS_VERSION_EXPORT_FORMAT: str = get_args(_ExportFormat)[0]
"""The ``format`` field of an exported Harness version: bumped if the export's shape changes."""

MAX_SYSTEM_PROMPT_CHARS = 16_000
"""The longest system prompt a Harness version may have (#152, recorded in experiments.md)."""
MAX_TURN_MESSAGE_TEMPLATE_CHARS = 4_000
"""The longest Turn message template: it is sent, rendered, with every model call."""
MAX_NO_TOOL_CALL_REMINDER_CHARS = 1_000
"""The longest no-tool-call reminder: a nudge back to the Tools, not a second prompt."""
MAX_CHANGE_NOTE_CHARS = 2_000
"""The longest Change note: a paragraph on what changed and why, quoted in experiments.md."""
MAX_TURN_BUDGET_LIMIT = 1_000_000
"""The highest any limit of a Turn budget may be: a guard against a typo, not a budget (#348)."""
ONE_LINE_TEXT = r"^[^\x00-\x1f\x7f-\x9f]*$"
"""A name is one line of text: no line breaks or control characters (#190). An Agent's name carries
its Harness version's, and is written into PGN headers. Also the form's check (ADR-0030), so the
pattern must mean the same in JavaScript."""

router = APIRouter(tags=["harness versions"])

_ONE_VERSION_PROBLEMS = problem_responses(problems.NO_SUCH_HARNESS_VERSION, problems.NO_DATABASE)


class HarnessVersionEntryResponse(HarnessVersionResponse):
    """A Harness version with its lineage."""

    based_on_id: UUID | None
    change_note: str | None
    created_at: datetime

    @classmethod
    def of_entry(cls, entry: HarnessVersionEntry) -> "HarnessVersionEntryResponse":
        return cls(
            **HarnessVersionResponse.of(entry.version).model_dump(),
            based_on_id=entry.based_on_id,
            change_note=entry.change_note,
            created_at=entry.created_at,
        )


class HarnessVersionExportResponse(HarnessVersionEntryResponse):
    """An exported Harness version: the version with its lineage, and the export's shape."""

    format: _ExportFormat = Field(description="The shape of the export; bumped if it changes.")


@router.get(
    "/harness-versions",
    responses=problem_responses(problems.INVALID_CURSOR, problems.NO_DATABASE),
)
def list_harness_versions(
    versions: HarnessVersionsDep,
    request: Request,
    response: Response,
    limit: LimitQuery = None,
    cursor: CursorQuery = None,
) -> list[HarnessVersionEntryResponse]:
    """The Harness versions with their change notes, oldest first.

    Every one without ``limit``; with it, a page, and a ``Link`` header to the next (ADR-0031).
    """
    entries = page(
        versions.list_harness_versions(after=cursor, limit=fetch_size(limit)),
        limit,
        id_of=lambda entry: entry.version.id,
        request=request,
        response=response,
    )
    return [HarnessVersionEntryResponse.of_entry(entry) for entry in entries]


class HarnessDraftResponse(BaseModel):
    """A Harness version's whole configuration as the form edits it, before it is stored."""

    name: str
    system_prompt: str
    turn_message_template: str
    no_tool_call_reminder: str
    tools: list[str]
    tool_call_protocol: Literal["native", "text"]
    temperature: float | None
    reasoning_effort: ReasoningEffort | None
    turn_budget: TurnBudgetResponse
    explanation_sentence_version: Literal[1] | None


# Declared before ``/harness-versions/{version_id}``, which would otherwise take its path.
@router.get("/harness-versions/starting-values")
def get_starting_values() -> HarnessDraftResponse:
    """What a setup built from zero starts with (research design §33.20).

    A short neutral system prompt, the standard Turn message template with its four placeholders,
    the `text` protocol, the "Move only" Tools (`bare`), no Explanation, the provider's default
    temperature (`null`) and the default Turn budget. They pass the preview as they are; send them,
    changed, with a note and no `based_on_id` to store a new version.
    """
    start = starting_values()
    return HarnessDraftResponse(
        name=start.name,
        system_prompt=start.system_prompt,
        turn_message_template=start.turn_message_template,
        no_tool_call_reminder=start.no_tool_call_reminder,
        tools=list(start.tools),
        tool_call_protocol=start.tool_call_protocol.value,
        temperature=start.temperature,
        reasoning_effort=start.reasoning_effort,
        turn_budget=TurnBudgetResponse.of(start.turn_budget),
        explanation_sentence_version=start.explanation_sentence_version,
    )


def _entry(versions: HarnessVersionRepository, version_id: UUID) -> HarnessVersionEntry:
    entry = versions.get_harness_version(version_id)
    if entry is None:
        raise UnknownHarnessVersion(version_id)
    return entry


@router.get("/harness-versions/{version_id}", responses=_ONE_VERSION_PROBLEMS)
def get_harness_version(
    version_id: UUID, versions: HarnessVersionsDep
) -> HarnessVersionEntryResponse:
    """One Harness version with its change note."""
    return HarnessVersionEntryResponse.of_entry(_entry(versions, version_id))


@router.get(
    "/harness-versions/{version_id}/export",
    responses={200: {"content": {"application/json": {}}}, **_ONE_VERSION_PROBLEMS},
    response_model=HarnessVersionExportResponse,
)
def export_harness_version(version_id: UUID, versions: HarnessVersionsDep) -> JSONResponse:
    """The version as a JSON file to download, for a reproducibility appendix.

    The body is the version as ``GET /api/harness-versions/{id}`` serves it, plus a ``format``
    field naming the export's shape.
    """
    entry = HarnessVersionEntryResponse.of_entry(_entry(versions, version_id))
    filename = re.sub(r"[^A-Za-z0-9._-]+", "-", entry.name)
    return JSONResponse(
        {"format": HARNESS_VERSION_EXPORT_FORMAT, **entry.model_dump(mode="json")},
        headers={"Content-Disposition": f'attachment; filename="harness-version-{filename}.json"'},
    )


class DiffRowResponse(BaseModel):
    """One row of a side-by-side diff: the left version's line and the right version's."""

    kind: DiffKind
    left: str | None
    right: str | None


class TextDiffResponse(BaseModel):
    field: str
    changed: bool
    rows: list[DiffRowResponse]


class SettingDiffResponse(BaseModel):
    field: str
    left: str | int | float | None
    right: str | int | float | None
    changed: bool


class ToolDiffResponse(BaseModel):
    """A Tool at least one of the versions offers, and whether each of them does."""

    name: str
    left: bool
    right: bool
    changed: bool


class HarnessDiffResponse(BaseModel):
    """Two versions compared: a line diff per prompt and template, their Tools, the settings."""

    left: HarnessVersionEntryResponse
    right: HarnessVersionEntryResponse
    texts: list[TextDiffResponse]
    tools: list[ToolDiffResponse]
    settings: list[SettingDiffResponse]


@router.get("/harness-versions/{left_id}/diff/{right_id}", responses=_ONE_VERSION_PROBLEMS)
def diff_harness_versions(
    left_id: UUID, right_id: UUID, versions: HarnessVersionsDep
) -> HarnessDiffResponse:
    """How the right version differs from the left one, side by side."""
    left, right = _entry(versions, left_id), _entry(versions, right_id)
    comparison = compare(left.version, right.version)
    return HarnessDiffResponse(
        left=HarnessVersionEntryResponse.of_entry(left),
        right=HarnessVersionEntryResponse.of_entry(right),
        texts=[
            TextDiffResponse(
                field=text.field,
                changed=text.changed,
                rows=[
                    DiffRowResponse(kind=row.kind, left=row.left, right=row.right)
                    for row in text.rows
                ],
            )
            for text in comparison.texts
        ],
        tools=[
            ToolDiffResponse(name=tool.name, left=tool.left, right=tool.right, changed=tool.changed)
            for tool in comparison.tools
        ],
        settings=[
            SettingDiffResponse(
                field=setting.field,
                left=setting.left,
                right=setting.right,
                changed=setting.changed,
            )
            for setting in comparison.settings
        ],
    )


class TurnBudgetRequest(BaseModel):
    """The Turn budget of the new version (ADR-0010). Every limit is from 1 to a million."""

    max_model_calls: int = Field(ge=1, le=MAX_TURN_BUDGET_LIMIT)
    max_output_tokens: int = Field(ge=1, le=MAX_TURN_BUDGET_LIMIT)
    max_illegal_move_attempts: int = Field(ge=1, le=MAX_TURN_BUDGET_LIMIT)
    max_malformed_tool_calls: int = Field(ge=1, le=MAX_TURN_BUDGET_LIMIT)
    max_note_chars: int = Field(ge=1, le=MAX_TURN_BUDGET_LIMIT)


class HarnessDraftRequest(BaseModel):
    """A Harness version's whole configuration, as the form sends it (for preview or saving)."""

    name: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True,
            min_length=1,
            max_length=MAX_HARNESS_VERSION_NAME_CHARS,
            pattern=ONE_LINE_TEXT,
        ),
    ]
    system_prompt: str = Field(
        min_length=1, max_length=MAX_SYSTEM_PROMPT_CHARS, pattern=WITHOUT_NUL
    )
    turn_message_template: str = Field(
        min_length=1,
        max_length=MAX_TURN_MESSAGE_TEMPLATE_CHARS,
        pattern=WITHOUT_NUL,
        description="Placeholders: {fen}, {side_to_move}, {move_number}, {opponent_last_move}, "
        "each written like this, without a format.",
    )
    no_tool_call_reminder: str = Field(
        min_length=1, max_length=MAX_NO_TOOL_CALL_REMINDER_CHARS, pattern=WITHOUT_NUL
    )
    tools: list[Annotated[str, StringConstraints(max_length=64)]] = Field(
        description="The Tools to offer, each once and in any order; `submit_move` is required. "
        "They are stored in the Tool server's fixed order (`GET /api/tools`)."
    )
    tool_call_protocol: Literal["native", "text"]
    temperature: float | None = Field(ge=0, le=2)
    reasoning_effort: ReasoningEffort | None
    turn_budget: TurnBudgetRequest
    explanation_sentence_version: Literal[1] | None = Field(
        default=None,
        description="Ask for an Explanation with every Move by adding this Explanation sentence on "
        "its own line after the system prompt (#222, research design §29); `null` or left out: ask "
        f"for none. Version 1 is `{EXPLANATION_SENTENCES[1]}`",
    )

    def to_version(self, tool_server: ToolServer) -> HarnessVersion:
        """The draft as a version. Raises ``InvalidHarnessVersion`` for its choice of Tools."""
        choice = tools_of_draft(self.tools, tool_server)
        return HarnessVersion(
            id=uuid4(),
            name=self.name,
            system_prompt=self.system_prompt,
            turn_message_template=self.turn_message_template,
            no_tool_call_reminder=self.no_tool_call_reminder,
            tool_set=choice.tool_set,
            tools=choice.tools,
            tool_call_protocol=ToolCallProtocol(self.tool_call_protocol),
            temperature=self.temperature,
            reasoning_effort=self.reasoning_effort,
            turn_budget=TurnBudget(**self.turn_budget.model_dump()),
            explanation_sentence_version=self.explanation_sentence_version,
        )


class NewHarnessVersionRequest(HarnessDraftRequest):
    """A new version made from an existing one: its configuration and why it changed."""

    based_on_id: UUID | None = Field(
        default=None,
        description="The version this one was made from; `null` or left out for a setup built "
        "from zero, the root of a new lineage (research design §33.20).",
    )
    change_note: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True,
            min_length=1,
            max_length=MAX_CHANGE_NOTE_CHARS,
            pattern=WITHOUT_NUL,
        ),
    ] = Field(
        description="What changed and why, or for a setup from zero why it is built this way. "
        "Required, not blank; stored stripped."
    )


class HarnessPreviewResponse(BaseModel):
    """What a Model would receive in the sample position (after 1. e4 e5 2. Nf3, Black to move)."""

    fen: str = Field(description="The sample position.")
    system_prompt: str = Field(
        description="The exact system prompt; under `text` it describes the protocol and Tools."
    )
    turn_message: str = Field(description="The exact Turn message, with a sample Note if any.")
    function_names: list[str] = Field(
        description="The Tools sent as native function definitions (none under `text`)."
    )


@router.post(
    "/harness-versions/preview", responses=problem_responses(problems.INVALID_HARNESS_VERSION)
)
async def preview_harness_version_draft(
    body: HarnessDraftRequest, tool_server: ToolServerDep
) -> HarnessPreviewResponse:
    """Render a draft's exact prompts for a sample position, without storing anything.

    422 if the draft could never be played: no `submit_move`, an unknown or repeated Tool, or a
    template that does not render.
    """
    shown = await preview_harness_version(body.to_version(tool_server), tool_server)
    return HarnessPreviewResponse(
        fen=shown.fen,
        system_prompt=shown.system_prompt,
        turn_message=shown.turn_message,
        function_names=list(shown.function_names),
    )


@router.post(
    "/harness-versions",
    status_code=status.HTTP_201_CREATED,
    responses=problem_responses(
        problems.INVALID_HARNESS_VERSION,
        problems.NO_SUCH_HARNESS_VERSION,
        problems.HARNESS_VERSION_NAME_TAKEN,
        problems.NO_DATABASE,
    ),
)
async def new_harness_version(
    body: NewHarnessVersionRequest,
    versions: HarnessVersionsDep,
    tool_server: ToolServerDep,
    now: ClockDep,
) -> HarnessVersionEntryResponse:
    """Store a new Harness version made from an existing one; the existing one never changes.

    Without ``based_on_id`` the version is built from zero (start from
    ``GET /api/harness-versions/starting-values``): it is the root of a new lineage, and its note
    says why it is built this way.

    422 without a change note or for a draft that preview refuses, 404 if ``based_on_id`` names
    no version, 409 if the name is taken.
    """
    entry = await create_harness_version(
        versions,
        tool_server,
        body.to_version(tool_server),
        based_on_id=body.based_on_id,
        change_note=body.change_note,
        now=now,
    )
    return HarnessVersionEntryResponse.of_entry(entry)
