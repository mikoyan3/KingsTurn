"""The Model lineup: the Models Experiments may use, and what is known about each (#29).

The lineup and its Tiers are decided in ``docs/thesis/experiments.md`` (2026-12-03). The
model-access check (``adapters/providers/check.py``) runs by hand and spends real tokens, so its
results are recorded here with the date of the run, as they are in ``experiments.md``: a new run
that changes a result updates both.
"""

from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date

from kingsturn.domain.harness import ToolCallProtocol

NON_REASONING_TIER = 1
REASONING_TIER = 2


@dataclass(frozen=True)
class AccessCheckResult:
    """One Model's result in a run of the model-access check (spec #14, Step 0)."""

    checked_on: date
    reachable: bool
    native_tool_calls: bool
    """Whether the Model answered the ``submit_move`` check with a native tool call."""


@dataclass(frozen=True)
class LineupModel:
    """A Model of the lineup, named by its Foundry deployment."""

    deployment: str
    display_name: str
    """The Model's name on screen, e.g. "GPT-4.1 mini" (research design §33.6)."""
    short_name: str
    """The Model's name where space is tight, e.g. "GPT"; a badge shows its first letter."""
    family: str
    reasoning: bool = field(kw_only=True)
    protocols: tuple[ToolCallProtocol, ...]
    """The Tool-call protocols the Model can play on, as the Models screen reports them. Not
    enforced: an Agent is not checked against them when it is made or queued."""
    access_check: AccessCheckResult | None
    """The last model-access check's result; ``None`` if the Model was never checked."""
    max_native_tools: int | None = None
    """The most Tools the Provider lets the Model be offered under ``native``; ``None`` when no
    limit is known. Shown, not enforced (research design §30): a native request over it is refused
    on the Turn's first model call, so the Turn aborts."""

    @property
    def tier(self) -> int:
        """Tier 1 holds the non-reasoning Models, Tier 2 the reasoning ones (CONTEXT.md: Tier)."""
        return REASONING_TIER if self.reasoning else NON_REASONING_TIER


_BOTH_PROTOCOLS = (ToolCallProtocol.NATIVE, ToolCallProtocol.TEXT)
_CHECK_OF_2026_12_12 = AccessCheckResult(date(2026, 12, 12), reachable=True, native_tool_calls=True)

LINEUP: tuple[LineupModel, ...] = (
    LineupModel(
        "gpt-4.1-mini",
        "GPT-4.1 mini",
        "GPT",
        "OpenAI",
        _BOTH_PROTOCOLS,
        _CHECK_OF_2026_12_12,
        reasoning=False,
    ),
    # Foundry refuses more than one native Tool for Llama: HTTP 400 ``UnsupportedToolUse``, found by
    # the Explanation trial (#211) and confirmed by the check's two-Tool probe on 2026-12-12 (#232).
    LineupModel(
        "Llama-3.3-70B-Instruct",
        "Llama 3.3",
        "Llama",
        "Meta",
        _BOTH_PROTOCOLS,
        _CHECK_OF_2026_12_12,
        reasoning=False,
        max_native_tools=1,
    ),
    LineupModel(
        "gpt-oss-120b",
        "GPT-OSS 120B",
        "GPT-OSS",
        "OpenAI",
        _BOTH_PROTOCOLS,
        _CHECK_OF_2026_12_12,
        reasoning=True,
    ),
)


def lineup_model(lineup: Iterable[LineupModel], deployment: str) -> LineupModel | None:
    """The Model of ``lineup`` with this deployment name; ``None`` for a Model outside it."""
    return next((model for model in lineup if model.deployment == deployment), None)
