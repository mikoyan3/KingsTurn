"""The Model lineup through the HTTP API (#29, product design §2: the Models screen).

``GET /api/models`` serves every Model of the lineup with its family, Tier, reasoning mode,
Tool-call protocols, the result of its last model-access check, and its entry in the current Price
table. The lineup is a domain constant, not a database table: the screen needs no database.
"""

from decimal import Decimal
from typing import Any, Unpack

from app_client import OtherDependencies, app_client
from kingsturn.domain.harness import ToolCallProtocol
from kingsturn.domain.lineup import LineupModel
from kingsturn.domain.pricing import ModelPrice, PriceTable


def models(**dependencies: Unpack[OtherDependencies]) -> list[dict[str, Any]]:
    with app_client(**dependencies) as api:
        response = api.get("/api/models")
    assert response.status_code == 200
    body: list[dict[str, Any]] = response.json()
    return body


def test_the_lineup_is_served_with_its_check_results_and_verified_prices() -> None:
    assert models() == [
        {
            "deployment": "gpt-4.1-mini",
            "display_name": "GPT-4.1 mini",
            "short_name": "GPT",
            "family": "OpenAI",
            "tier": 1,
            "reasoning": False,
            "protocols": ["native", "text"],
            "max_native_tools": None,
            "access_check": {
                "checked_on": "2026-12-12",
                "reachable": True,
                "native_tool_calls": True,
            },
            "price": {
                "price_table_version": "v2",
                "verified": True,
                "input_per_million": "0.40",
                "output_per_million": "1.60",
                "reasoning_per_million": None,
            },
        },
        {
            "deployment": "Llama-3.3-70B-Instruct",
            "display_name": "Llama 3.3",
            "short_name": "Llama",
            "family": "Meta",
            "tier": 1,
            "reasoning": False,
            "protocols": ["native", "text"],
            "max_native_tools": 1,
            "access_check": {
                "checked_on": "2026-12-12",
                "reachable": True,
                "native_tool_calls": True,
            },
            "price": {
                "price_table_version": "v2",
                "verified": True,
                "input_per_million": "0.71",
                "output_per_million": "0.71",
                "reasoning_per_million": None,
            },
        },
        {
            "deployment": "gpt-oss-120b",
            "display_name": "GPT-OSS 120B",
            "short_name": "GPT-OSS",
            "family": "OpenAI",
            "tier": 2,
            "reasoning": True,
            "protocols": ["native", "text"],
            "max_native_tools": None,
            "access_check": {
                "checked_on": "2026-12-12",
                "reachable": True,
                "native_tool_calls": True,
            },
            "price": {
                "price_table_version": "v2",
                "verified": True,
                "input_per_million": "0.15",
                "output_per_million": "0.60",
                "reasoning_per_million": None,
            },
        },
    ]


def test_a_model_without_a_price_or_a_check_result_is_served_with_nulls() -> None:
    unchecked = LineupModel(
        "new-model",
        "Mistral Large",
        "Mistral",
        "Mistral",
        (ToolCallProtocol.TEXT,),
        None,
        reasoning=True,
    )
    verified = PriceTable(version="v9", verified=True, prices={})

    [served] = models(lineup=(unchecked,), price_table=verified)

    assert served == {
        "deployment": "new-model",
        "display_name": "Mistral Large",
        "short_name": "Mistral",
        "family": "Mistral",
        "tier": 2,
        "reasoning": True,
        "protocols": ["text"],
        "max_native_tools": None,
        "access_check": None,
        "price": None,
    }


def test_a_verified_price_with_its_own_reasoning_price_is_served_as_verified() -> None:
    model = LineupModel(
        "priced",
        "Priced",
        "Priced",
        "OpenAI",
        (ToolCallProtocol.NATIVE,),
        None,
        reasoning=True,
    )
    table = PriceTable(
        version="v2",
        verified=True,
        prices={"priced": ModelPrice(Decimal("1.10"), Decimal("4.40"), Decimal("8.00"))},
    )

    [served] = models(lineup=(model,), price_table=table)

    assert served["price"] == {
        "price_table_version": "v2",
        "verified": True,
        "input_per_million": "1.10",
        "output_per_million": "4.40",
        "reasoning_per_million": "8.00",
    }
