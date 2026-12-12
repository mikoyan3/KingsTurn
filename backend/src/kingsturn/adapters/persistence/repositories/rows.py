"""What every SQL repository shares: NUL-safe text, and the configuration rows as domain values."""

from kingsturn.adapters.persistence.tables import AgentRow, HarnessVersionRow
from kingsturn.application.ports.harness_versions import HarnessVersionEntry
from kingsturn.domain.harness import (
    Agent,
    HarnessVersion,
    ReasoningEffort,
    ToolCallProtocol,
    TurnBudget,
)
from kingsturn.domain.tools import TOOL_PRESETS

NUL = "\x00"
# SYMBOL FOR NULL: what a NUL character is stored as, since Postgres text rejects NUL (ADR-0017).
NUL_SYMBOL = "␀"


class NulSafe:
    """Makes text storable in Postgres, remembering whether any NUL had to be replaced."""

    def __init__(self) -> None:
        self.replaced = False

    def __call__(self, text: str) -> str:
        if NUL not in text:
            return text
        self.replaced = True
        return text.replace(NUL, NUL_SYMBOL)

    def optional(self, text: str | None) -> str | None:
        return None if text is None else self(text)


def harness_from_row(row: HarnessVersionRow) -> HarnessVersion:
    # The column is a plain string; it is only ever written from a validated ReasoningEffort.
    effort: ReasoningEffort | None = row.reasoning_effort  # type: ignore[assignment]
    return HarnessVersion(
        id=row.id,
        name=row.name,
        system_prompt=row.system_prompt,
        turn_message_template=row.turn_message_template,
        no_tool_call_reminder=row.no_tool_call_reminder,
        tool_set=row.tool_set,
        tools=TOOL_PRESETS[row.tool_set] if row.tools is None else tuple(row.tools),
        tool_call_protocol=ToolCallProtocol(row.tool_call_protocol),
        temperature=row.temperature,
        reasoning_effort=effort,
        turn_budget=TurnBudget(
            max_model_calls=row.max_model_calls,
            max_output_tokens=row.max_output_tokens,
            max_illegal_move_attempts=row.max_illegal_move_attempts,
            max_malformed_tool_calls=row.max_malformed_tool_calls,
            max_note_chars=row.max_note_chars,
        ),
        explanation_sentence_version=row.explanation_sentence_version,
    )


def harness_entry_from_row(row: HarnessVersionRow) -> HarnessVersionEntry:
    return HarnessVersionEntry(
        version=harness_from_row(row),
        based_on_id=row.based_on_id,
        change_note=row.change_note,
        created_at=row.created_at,
    )


def agent_from_row(row: AgentRow) -> Agent:
    return Agent(
        id=row.id, name=row.name, model=row.model, harness=harness_from_row(row.harness_version)
    )
