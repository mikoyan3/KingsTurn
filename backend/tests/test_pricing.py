"""Price tables turn token counts into USD; a Model a table does not list has no cost."""

from decimal import Decimal

import pytest

from kingsturn.domain.lineup import LINEUP
from kingsturn.domain.pricing import (
    CURRENT_PRICE_TABLE,
    PRICE_TABLE_V1,
    ModelPrice,
    PriceTable,
    price_table,
    total_cost,
)


@pytest.mark.parametrize(
    ("model", "expected"),
    [
        # 1M input + 1M output tokens cost exactly the per-1M prices.
        ("gpt-4.1-mini", Decimal("2.00")),  # 0.40 + 1.60
        ("Llama-3.3-70B-Instruct", Decimal("1.42")),  # 0.71 + 0.71
        ("gpt-oss-120b", Decimal("0.75")),  # 0.15 + 0.60
    ],
)
def test_v1_prices_the_models_it_was_written_for(model: str, expected: Decimal) -> None:
    assert PRICE_TABLE_V1.cost(model, 1_000_000, 1_000_000) == expected


def test_the_current_price_table_prices_every_lineup_model() -> None:
    assert {model.deployment for model in LINEUP} <= CURRENT_PRICE_TABLE.prices.keys()


def test_cost_scales_with_token_counts_without_float_noise() -> None:
    cost = PRICE_TABLE_V1.cost("gpt-4.1-mini", input_tokens=100, output_tokens=20)

    assert cost == Decimal("0.000072")  # 100 * 0.40/1M + 20 * 1.60/1M


def test_reasoning_tokens_are_part_of_output_and_billed_at_the_output_price_by_default() -> None:
    plain = PRICE_TABLE_V1.cost("gpt-oss-120b", 1000, 500)
    reasoning = PRICE_TABLE_V1.cost("gpt-oss-120b", 1000, 500, reasoning_tokens=400)

    assert plain == reasoning


def test_a_separate_reasoning_price_applies_to_the_reasoning_share_of_the_output() -> None:
    table = PriceTable(
        version="t",
        verified=True,
        prices={
            "m": ModelPrice(
                input_per_million=Decimal(1),
                output_per_million=Decimal(2),
                reasoning_per_million=Decimal(10),
            )
        },
    )

    # 1000 output tokens of which 400 reasoning: 600 * 2 + 400 * 10 per 1M, plus 1000 * 1 input.
    assert table.cost("m", 1000, 1000, reasoning_tokens=400) == Decimal("0.006200")


def test_an_unknown_model_has_no_cost() -> None:
    assert PRICE_TABLE_V1.cost("some-new-model", 1000, 1000) is None


def test_v1_stays_readable_and_unverified() -> None:
    """Stored costs name v1, so it is kept as it was."""
    assert price_table("v1") is PRICE_TABLE_V1
    assert PRICE_TABLE_V1.verified is False


def test_new_model_calls_are_priced_with_the_verified_v2() -> None:
    assert CURRENT_PRICE_TABLE.version == "v2"
    assert CURRENT_PRICE_TABLE.verified is True
    assert price_table("v2") is CURRENT_PRICE_TABLE


@pytest.mark.parametrize(
    ("model", "input_price", "output_price"),
    [
        # Azure Retail Prices API, francecentral, Global Standard meters, read on 2026-12-10.
        ("gpt-4.1-mini", "0.40", "1.60"),
        ("Llama-3.3-70B-Instruct", "0.71", "0.71"),
        ("gpt-oss-120b", "0.15", "0.60"),
    ],
)
def test_v2_has_azures_list_prices(model: str, input_price: str, output_price: str) -> None:
    table = price_table("v2")

    assert table.cost(model, 1_000_000, 0) == Decimal(input_price)
    assert table.cost(model, 0, 1_000_000) == Decimal(output_price)


def test_total_cost_adds_priced_costs() -> None:
    assert total_cost([Decimal("0.1"), Decimal("0.25")]) == Decimal("0.35")
    assert total_cost([]) == Decimal(0)


def test_total_cost_is_unknown_when_any_cost_is_unknown() -> None:
    assert total_cost([Decimal("0.1"), None]) is None
