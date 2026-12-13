"""The Model lineup for the Models screen (#29): what each Model is, its check result, its price."""

from datetime import date
from decimal import Decimal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from kingsturn.adapters.http.dependencies import LineupDep, PriceTableDep
from kingsturn.domain.harness import ToolCallProtocol
from kingsturn.domain.lineup import AccessCheckResult, LineupModel
from kingsturn.domain.pricing import PriceTable

router = APIRouter(tags=["models"])


class AccessCheckResponse(BaseModel):
    """The Model's result in the last run of the model-access check."""

    checked_on: date
    reachable: bool
    native_tool_calls: bool

    @classmethod
    def of(cls, check: AccessCheckResult) -> "AccessCheckResponse":
        return cls(
            checked_on=check.checked_on,
            reachable=check.reachable,
            native_tool_calls=check.native_tool_calls,
        )


class ModelPriceResponse(BaseModel):
    """The Model's entry in the current Price table: USD per 1M tokens, as decimal strings.

    ``verified`` is false until the table has been checked with the Provider; costs computed from
    an unverified table must not be cited. ``reasoning_per_million`` is ``null`` when reasoning
    tokens are billed as output tokens.
    """

    price_table_version: str
    verified: bool
    input_per_million: Decimal
    output_per_million: Decimal
    reasoning_per_million: Decimal | None


class ModelResponse(BaseModel):
    """One Model of the lineup."""

    deployment: str = Field(description="The Foundry deployment name: the Model's id in the API.")
    display_name: str = Field(description="The Model's name on screen, e.g. ``GPT-4.1 mini``.")
    short_name: str = Field(
        description="The Model's name where space is tight, e.g. ``GPT``; a badge shows its "
        "first letter."
    )
    family: str
    tier: int
    reasoning: bool
    protocols: list[ToolCallProtocol]
    max_native_tools: int | None
    access_check: AccessCheckResponse | None
    price: ModelPriceResponse | None

    @classmethod
    def of(cls, model: LineupModel, prices: PriceTable) -> "ModelResponse":
        price = prices.prices.get(model.deployment)
        return cls(
            deployment=model.deployment,
            display_name=model.display_name,
            short_name=model.short_name,
            family=model.family,
            tier=model.tier,
            reasoning=model.reasoning,
            protocols=list(model.protocols),
            max_native_tools=model.max_native_tools,
            access_check=None
            if model.access_check is None
            else AccessCheckResponse.of(model.access_check),
            price=None
            if price is None
            else ModelPriceResponse(
                price_table_version=prices.version,
                verified=prices.verified,
                input_per_million=price.input_per_million,
                output_per_million=price.output_per_million,
                reasoning_per_million=price.reasoning_per_million,
            ),
        )


@router.get("/models")
def list_models(lineup: LineupDep, prices: PriceTableDep) -> list[ModelResponse]:
    """Every Model of the lineup, in lineup order, with its current Price table entry.

    ``price`` is ``null`` for a Model the current Price table has no price for: its costs are
    unknown. ``access_check`` is ``null`` for a Model the model-access check never ran on.
    ``max_native_tools`` is the most Tools the Provider lets the Model be offered under ``native``,
    ``null`` when no limit is known; a native Harness version that offers more aborts every Turn.
    """
    return [ModelResponse.of(model, prices) for model in lineup]
