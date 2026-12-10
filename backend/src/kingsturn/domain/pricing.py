"""Price tables: USD per 1M tokens per Model, versioned (CONTEXT.md: Price table).

Every stored cost names the Price table version that produced it, so a corrected table never
silently rewrites old results: add a new version, keep the old one. Money is ``Decimal``, never
``float``.
"""

from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from decimal import Decimal
from types import MappingProxyType

_MILLION = Decimal(1_000_000)
# Prices have two decimals per 1M tokens, so a cost is exact at 8 places; 10 leaves room.
COST_PRECISION = Decimal("0.0000000001")
"""The scale of every stored cost (``model_calls.cost_usd`` is ``Numeric(18, 10)``)."""


@dataclass(frozen=True)
class ModelPrice:
    """USD per 1M tokens for one Model.

    Reasoning tokens are part of the output tokens (``TokenUsage``). They are billed at the output
    price unless the Provider bills them separately, in which case ``reasoning_per_million`` is set.
    """

    input_per_million: Decimal
    output_per_million: Decimal
    reasoning_per_million: Decimal | None = None


@dataclass(frozen=True)
class PriceTable:
    """A named, immutable list of prices. ``verified`` is False until checked with the Provider."""

    version: str
    verified: bool
    prices: Mapping[str, ModelPrice]

    def cost(
        self, model: str, input_tokens: int, output_tokens: int, reasoning_tokens: int = 0
    ) -> Decimal | None:
        """USD for one model call, or ``None`` when this table has no price for ``model``."""
        price = self.prices.get(model)
        if price is None:
            return None
        reasoning_price = price.reasoning_per_million
        if reasoning_price is None:
            reasoning_tokens = 0  # billed like any other output token
        reasoning_cost = Decimal(reasoning_tokens) * (reasoning_price or Decimal(0))
        output_cost = Decimal(output_tokens - reasoning_tokens) * price.output_per_million
        input_cost = Decimal(input_tokens) * price.input_per_million
        return ((input_cost + output_cost + reasoning_cost) / _MILLION).quantize(COST_PRECISION)


def total_cost(costs: Iterable[Decimal | None]) -> Decimal | None:
    """The sum of ``costs``, or ``None`` if any is unknown: an incomplete sum is not a total."""
    total = Decimal(0)
    for cost in costs:
        if cost is None:
            return None
        total += cost
    return total


# Approximate public prices noted on 2026-12-03, never checked themselves. Kept because stored costs
# name it; v2 found the same prices on Azure's price list.
PRICE_TABLE_V1 = PriceTable(
    version="v1",
    verified=False,
    prices=MappingProxyType(
        {
            "gpt-4.1-mini": ModelPrice(Decimal("0.40"), Decimal("1.60")),
            "Llama-3.3-70B-Instruct": ModelPrice(Decimal("0.71"), Decimal("0.71")),
            "gpt-oss-120b": ModelPrice(Decimal("0.15"), Decimal("0.60")),
        }
    ),
)

# Azure's list prices for the lineup's Global Standard deployments in francecentral, read from the
# Azure Retail Prices API on 2026-12-10 (#204; the meters are in docs/thesis/experiments.md).
PRICE_TABLE_V2 = PriceTable(
    version="v2",
    verified=True,
    prices=MappingProxyType(
        {
            "gpt-4.1-mini": ModelPrice(Decimal("0.40"), Decimal("1.60")),
            "Llama-3.3-70B-Instruct": ModelPrice(Decimal("0.71"), Decimal("0.71")),
            "gpt-oss-120b": ModelPrice(Decimal("0.15"), Decimal("0.60")),
        }
    ),
)

# The table new model calls are priced with.
CURRENT_PRICE_TABLE = PRICE_TABLE_V2

_PRICE_TABLES = {table.version: table for table in (PRICE_TABLE_V1, PRICE_TABLE_V2)}


def price_table(version: str) -> PriceTable:
    """The Price table a stored cost names. Every version ever used is kept, so it is there."""
    return _PRICE_TABLES[version]
