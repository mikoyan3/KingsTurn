"""Persistence port for where the credit went (#33): the stored model calls' cost, broken down.

What the Spending screen and an Experiment's Cost tile show. Every amount is a sum of the stored
model calls' ``cost_usd``, the same values the Spending caps check (``SpendRepository``), so the
breakdowns add up to the spend so far. Unpriced calls add nothing to a sum and are counted apart.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from decimal import Decimal
from typing import Protocol
from uuid import UUID


@dataclass(frozen=True)
class CostTally:
    """What a set of stored Turns cost: the sum of their priced model calls, and what was played.

    ``model_calls`` counts every call, priced or not; ``unpriced_model_calls`` those whose Model
    had no price, which add nothing to ``spend_usd``. ``moves`` counts the Turns that ended in a
    Move (a Forfeit or an aborted Turn has none).
    """

    spend_usd: Decimal
    model_calls: int
    unpriced_model_calls: int
    turns: int
    moves: int


NOTHING_SPENT = CostTally(
    spend_usd=Decimal(0), model_calls=0, unpriced_model_calls=0, turns=0, moves=0
)
"""The tally of an Agent or Game with no stored Turn."""


@dataclass(frozen=True)
class ModelSpend:
    """What the stored model calls of one Model cost, across every Experiment."""

    model: str
    spend_usd: Decimal
    model_calls: int
    unpriced_model_calls: int


class SpendBreakdownRepository(Protocol):
    """The stored model calls' cost, summed by Model, by Agent and by Game."""

    def spend_usd(self, experiment_id: UUID | None = None) -> Decimal:
        """USD of every priced model call stored in the Experiment's Games, or in all Games."""
        ...

    def spend_by_model(self) -> list[ModelSpend]:
        """Each Model with a stored model call, by its deployment name, most spent first."""
        ...

    def price_table_versions(self) -> list[str]:
        """The Price table versions the stored costs were computed with, in name order."""
        ...

    def cost_by_game_and_agent(self, experiment_id: UUID) -> Mapping[tuple[UUID, UUID], CostTally]:
        """Each Agent's Turns in each of the Experiment's Games, by ``(game id, agent id)``.

        Read in one statement, so one snapshot: the Cost tile folds it into its Agent rows, Game
        rows and total, which then add up even while a Game is being played. A pair without a
        stored Turn is absent.
        """
        ...
