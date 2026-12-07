"""Referee settings: how the Engine searches when it produces Evaluations (CONTEXT.md).

The values are recorded with every Evaluation set, together with the Engine's own name and version
as it reports itself, so a result can always be traced to the search that produced it. A change of
the defaults is a new ``REFEREE_SETTINGS_V<n>``, recorded in docs/thesis/experiments.md.
"""

from dataclasses import dataclass


@dataclass(frozen=True, kw_only=True)
class RefereeSettings:
    """One search setup of the Referee.

    A fixed node count on one thread gives the same Evaluation on any machine (research design
    §11); a time limit would not. ``multipv`` is 2 so the second-best line shows a Great move.
    """

    nodes: int
    hash_mb: int
    threads: int = 1
    multipv: int = 2


REFEREE_SETTINGS_V1 = RefereeSettings(nodes=1_000_000, hash_mb=64, threads=1, multipv=2)
"""The settings every finished Game is evaluated with (decided 2026-12-07, #125)."""
