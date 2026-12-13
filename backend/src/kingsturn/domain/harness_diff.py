"""Comparing two Harness versions (#28, product design §7: Compare).

The prompts and the template are shown as a side-by-side line diff, the settings as a table, and
the Tools one by one (ADR-0036).

Lines are matched with ``difflib``. A replaced block is paired line by line as ``changed`` rows;
what is left over on either side becomes ``removed`` or ``added`` rows with an empty other side.
"""

import difflib
from dataclasses import dataclass
from itertools import zip_longest
from typing import Literal

from kingsturn.domain.harness import HarnessVersion
from kingsturn.domain.tools import TOOL_ORDER

DiffKind = Literal["same", "changed", "removed", "added"]


@dataclass(frozen=True)
class DiffRow:
    """One row of the side-by-side view: the old line on the left, the new one on the right."""

    kind: DiffKind
    left: str | None
    right: str | None


def side_by_side(before: str, after: str) -> list[DiffRow]:
    """The rows that show ``before`` and ``after`` side by side, top to bottom."""
    old, new = before.splitlines(), after.splitlines()
    rows: list[DiffRow] = []
    matcher = difflib.SequenceMatcher(a=old, b=new, autojunk=False)
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            rows.extend(DiffRow("same", line, line) for line in old[i1:i2])
            continue
        for left, right in zip_longest(old[i1:i2], new[j1:j2]):
            if left is None:
                rows.append(DiffRow("added", None, right))
            elif right is None:
                rows.append(DiffRow("removed", left, None))
            else:
                rows.append(DiffRow("changed", left, right))
    return rows


TEXT_FIELDS = ("system_prompt", "turn_message_template", "no_tool_call_reminder")
"""The texts compared line by line, in the order the comparison shows them."""
SETTING_FIELDS = (
    "name",
    "tool_call_protocol",
    "temperature",
    "reasoning_effort",
    "max_model_calls",
    "max_output_tokens",
    "max_illegal_move_attempts",
    "max_malformed_tool_calls",
    "max_note_chars",
    "explanation_sentence_version",
)
"""The settings compared in a table, in the order it shows them."""

Setting = str | int | float | None


@dataclass(frozen=True)
class TextDiff:
    field: str
    changed: bool
    rows: tuple[DiffRow, ...]


@dataclass(frozen=True)
class SettingDiff:
    field: str
    left: Setting
    right: Setting

    @property
    def changed(self) -> bool:
        return self.left != self.right


@dataclass(frozen=True)
class ToolDiff:
    """Whether each side offers a Tool that at least one of them offers."""

    name: str
    left: bool
    right: bool

    @property
    def changed(self) -> bool:
        return self.left != self.right


@dataclass(frozen=True)
class HarnessComparison:
    """Two Harness versions compared: a text diff per prompt and template, their Tools, a table of
    settings."""

    texts: tuple[TextDiff, ...]
    tools: tuple[ToolDiff, ...]
    settings: tuple[SettingDiff, ...]


def compare(left: HarnessVersion, right: HarnessVersion) -> HarnessComparison:
    """How ``right`` differs from ``left``."""
    texts = tuple(
        TextDiff(
            field,
            getattr(left, field) != getattr(right, field),
            tuple(side_by_side(getattr(left, field), getattr(right, field))),
        )
        for field in TEXT_FIELDS
    )
    old, new = _settings(left), _settings(right)
    return HarnessComparison(
        texts,
        _tools(left.tools, right.tools),
        tuple(SettingDiff(f, old[f], new[f]) for f in SETTING_FIELDS),
    )


def _tools(left: tuple[str, ...], right: tuple[str, ...]) -> tuple[ToolDiff, ...]:
    """Every Tool either side offers, in the fixed order; one that no longer exists comes last."""
    either = {*left, *right}
    offered = [*(t for t in TOOL_ORDER if t in either), *sorted(either.difference(TOOL_ORDER))]
    return tuple(ToolDiff(name, name in left, name in right) for name in offered)


def _settings(version: HarnessVersion) -> dict[str, Setting]:
    budget = version.turn_budget
    return {
        "name": version.name,
        "tool_call_protocol": str(version.tool_call_protocol),
        "temperature": version.temperature,
        "reasoning_effort": version.reasoning_effort,
        "max_model_calls": budget.max_model_calls,
        "max_output_tokens": budget.max_output_tokens,
        "max_illegal_move_attempts": budget.max_illegal_move_attempts,
        "max_malformed_tool_calls": budget.max_malformed_tool_calls,
        "max_note_chars": budget.max_note_chars,
        "explanation_sentence_version": version.explanation_sentence_version,
    }
