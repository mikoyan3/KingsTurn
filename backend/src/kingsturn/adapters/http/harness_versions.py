"""Harness versions: list, read, make a new version from an existing one, preview, diff, export.

A stored Harness version never changes (ADR-0006): there is no update or delete. A change is a new
version made from an existing one, with a required "what changed and why" note (#28).
"""

import re
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Request, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, StringConstraints

from kingsturn.adapters.http.games import HarnessVersionResponse
from kingsturn.application.harness_versions import (
    InvalidHarnessVersion,
    UnknownHarnessVersion,
    create_harness_version,
    preview_harness_version,
)
from kingsturn.application.ports.harness_versions import (
    HarnessVersionEntry,
    HarnessVersionNameTaken,
    HarnessVersionRepository,
)
from kingsturn.domain.harness import HarnessVersion, ToolCallProtocol, TurnBudget
from kingsturn.domain.harness_diff import DiffKind, compare

EXPORT_FORMAT = "kingsturn.harness-version/1"
"""The ``format`` field of an exported Harness version: bumped if the export's shape changes."""

router = APIRouter(tags=["harness versions"])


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

    format: Literal["kingsturn.harness-version/1"] = Field(
        description="The shape of the export; bumped if it changes."
    )


def _versions(request: Request) -> HarnessVersionRepository:
    """The Harness version repository the app was built with, or 503 without a database."""
    versions: HarnessVersionRepository | None = request.app.state.harness_versions
    if versions is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "No database is configured.")
    return versions


@router.get("/harness-versions")
def list_harness_versions(request: Request) -> list[HarnessVersionEntryResponse]:
    """Every Harness version with its change note, oldest first."""
    return [
        HarnessVersionEntryResponse.of_entry(e) for e in _versions(request).list_harness_versions()
    ]


def _entry(request: Request, version_id: UUID) -> HarnessVersionEntry:
    entry = _versions(request).get_harness_version(version_id)
    if entry is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such Harness version.")
    return entry


@router.get("/harness-versions/{version_id}")
def get_harness_version(version_id: UUID, request: Request) -> HarnessVersionEntryResponse:
    """One Harness version with its change note."""
    return HarnessVersionEntryResponse.of_entry(_entry(request, version_id))


@router.get(
    "/harness-versions/{version_id}/export",
    responses={200: {"content": {"application/json": {}}}},
    response_model=HarnessVersionExportResponse,
)
def export_harness_version(version_id: UUID, request: Request) -> JSONResponse:
    """The version as a JSON file to download, for a reproducibility appendix.

    The body is the version as ``GET /api/harness-versions/{id}`` serves it, plus a ``format``
    field naming the export's shape.
    """
    entry = HarnessVersionEntryResponse.of_entry(_entry(request, version_id))
    filename = re.sub(r"[^A-Za-z0-9._-]+", "-", entry.name)
    return JSONResponse(
        {"format": EXPORT_FORMAT, **entry.model_dump(mode="json")},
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


class HarnessDiffResponse(BaseModel):
    """Two versions compared: a line diff per prompt and template, a table of settings."""

    left: HarnessVersionEntryResponse
    right: HarnessVersionEntryResponse
    texts: list[TextDiffResponse]
    settings: list[SettingDiffResponse]


@router.get("/harness-versions/{left_id}/diff/{right_id}")
def diff_harness_versions(left_id: UUID, right_id: UUID, request: Request) -> HarnessDiffResponse:
    """How the right version differs from the left one, side by side."""
    left, right = _entry(request, left_id), _entry(request, right_id)
    comparison = compare(left.version, right.version)
    return HarnessDiffResponse(
        left=HarnessVersionEntryResponse.of_entry(left),
        right=HarnessVersionEntryResponse.of_entry(right),
        texts=[
            TextDiffResponse(
                field=text.field,
                changed=text.changed,
                rows=[DiffRowResponse(kind=r.kind, left=r.left, right=r.right) for r in text.rows],
            )
            for text in comparison.texts
        ],
        settings=[
            SettingDiffResponse(field=s.field, left=s.left, right=s.right, changed=s.changed)
            for s in comparison.settings
        ],
    )


class TurnBudgetRequest(BaseModel):
    """The Turn budget of the new version (ADR-0010). Every limit is at least 1."""

    max_model_calls: int = Field(ge=1)
    max_output_tokens: int = Field(ge=1)
    max_illegal_move_attempts: int = Field(ge=1)
    max_malformed_tool_calls: int = Field(ge=1)
    max_note_chars: int = Field(ge=1)


class HarnessDraftRequest(BaseModel):
    """A Harness version's whole configuration, as the form sends it (for preview or saving)."""

    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    system_prompt: str = Field(min_length=1)
    turn_message_template: str = Field(
        min_length=1,
        description="Placeholders: {fen}, {side_to_move}, {move_number}, {opponent_last_move}.",
    )
    no_tool_call_reminder: str = Field(min_length=1)
    tool_set: str = Field(min_length=1, max_length=64)
    tool_call_protocol: Literal["native", "text"]
    temperature: float | None = Field(ge=0, le=2)
    reasoning_effort: Literal["low", "medium", "high"] | None
    turn_budget: TurnBudgetRequest

    def to_version(self) -> HarnessVersion:
        return HarnessVersion(
            id=uuid4(),
            name=self.name,
            system_prompt=self.system_prompt,
            turn_message_template=self.turn_message_template,
            no_tool_call_reminder=self.no_tool_call_reminder,
            tool_set=self.tool_set,
            tool_call_protocol=ToolCallProtocol(self.tool_call_protocol),
            temperature=self.temperature,
            reasoning_effort=self.reasoning_effort,
            turn_budget=TurnBudget(**self.turn_budget.model_dump()),
        )


class NewHarnessVersionRequest(HarnessDraftRequest):
    """A new version made from an existing one: its configuration and why it changed."""

    based_on_id: UUID = Field(description="The version this one was made from.")
    change_note: str = Field(description="What changed and why. Required, not blank.")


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


@router.post("/harness-versions/preview")
async def preview_harness_version_draft(
    body: HarnessDraftRequest, request: Request
) -> HarnessPreviewResponse:
    """Render a draft's exact prompts for a sample position, without storing anything.

    422 if the draft could never be played: an unknown Tool set or a template that does not render.
    """
    try:
        shown = await preview_harness_version(
            body.to_version(), request.app.state.dependencies.tool_server
        )
    except InvalidHarnessVersion as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error)) from error
    return HarnessPreviewResponse(
        fen=shown.fen,
        system_prompt=shown.system_prompt,
        turn_message=shown.turn_message,
        function_names=list(shown.function_names),
    )


@router.post("/harness-versions", status_code=status.HTTP_201_CREATED)
async def new_harness_version(
    body: NewHarnessVersionRequest, request: Request
) -> HarnessVersionEntryResponse:
    """Store a new Harness version made from an existing one; the existing one never changes.

    422 without a change note or for a draft that preview refuses, 404 if ``based_on_id`` names
    no version, 409 if the name is taken.
    """
    try:
        entry = await create_harness_version(
            _versions(request),
            request.app.state.dependencies.tool_server,
            body.to_version(),
            based_on_id=body.based_on_id,
            change_note=body.change_note,
            now=request.app.state.now,
        )
    except InvalidHarnessVersion as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error)) from error
    except UnknownHarnessVersion as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(error)) from error
    except HarnessVersionNameTaken as error:
        raise HTTPException(status.HTTP_409_CONFLICT, str(error)) from error
    return HarnessVersionEntryResponse.of_entry(entry)
