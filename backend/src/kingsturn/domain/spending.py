"""Spending caps (#27, research design §9): a conservative per-Game estimate and the cap check.

Before each Game starts, the spend so far plus this estimate must stay within the Experiment's
Spending cap and the global cap. The estimate is deliberately high: overshoot is bounded by one
Game only if the estimate is not optimistic.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID

from kingsturn.domain.harness import Agent
from kingsturn.domain.pricing import COST_PRECISION, CURRENT_PRICE_TABLE, PriceTable


@dataclass(frozen=True)
class EstimateAssumptions:
    """What a Turn is assumed to cost before an Agent has played (docs/thesis/experiments.md)."""

    model_calls_per_turn: int = 3
    input_tokens_per_call: int = 6000
    turns_per_side: int = 60
    measured_margin: Decimal = Decimal("1.5")


ESTIMATE_ASSUMPTIONS_V1 = EstimateAssumptions()

DEFAULT_EXPERIMENT_SPENDING_CAP_USD = Decimal(10)
"""An Experiment's Spending cap unless it is set otherwise (the stored column's default)."""

DEFAULT_GLOBAL_SPENDING_CAP_USD = Decimal(60)
"""The cap on all model-token spend (research design §9), unless configured otherwise."""


def estimate_game_cost(
    white: Agent,
    black: Agent,
    *,
    measured_cost_per_turn: Mapping[UUID, Decimal],
    price_table: PriceTable = CURRENT_PRICE_TABLE,
    assumptions: EstimateAssumptions = ESTIMATE_ASSUMPTIONS_V1,
) -> Decimal | None:
    """USD one Game between ``white`` and ``black`` is assumed to cost at most.

    ``None`` when a side cannot be estimated (its Model has no price in ``price_table``).
    """
    sides = [
        _side_cost(agent, measured_cost_per_turn.get(agent.id), price_table, assumptions)
        for agent in (white, black)
    ]
    if None in sides:
        return None
    return sum((side for side in sides if side is not None), Decimal(0))


def _side_cost(
    agent: Agent,
    measured: Decimal | None,
    price_table: PriceTable,
    assumptions: EstimateAssumptions,
) -> Decimal | None:
    if measured is not None:
        return measured * assumptions.measured_margin * assumptions.turns_per_side
    call = price_table.cost(
        agent.model, assumptions.input_tokens_per_call, agent.harness.turn_budget.max_output_tokens
    )
    if call is None:
        return None
    per_turn = call * assumptions.model_calls_per_turn
    return per_turn * assumptions.turns_per_side


def check_spending_caps(
    *,
    estimate: Decimal | None,
    experiment_spend: Decimal,
    experiment_cap: Decimal,
    global_spend: Decimal,
    global_cap: Decimal,
) -> str | None:
    """Why the next Game must not start, or ``None`` if it may (CONTEXT.md: Spending cap).

    A Game may start only if the spend so far plus its ``estimate`` stays within both caps. Checked
    only between Games, so a running Game is never cut off: the worst overshoot is one Game.
    """
    if estimate is None:
        return "The next Game's cost cannot be estimated: a Model has no price in the Price table."
    for name, spend, cap in (
        ("global", global_spend, global_cap),
        ("Experiment's", experiment_spend, experiment_cap),
    ):
        if spend + estimate > cap:
            return (
                f"The {name} Spending cap would be exceeded: {_usd(spend)} spent + "
                f"{_usd(estimate)} estimated for the next Game > {_usd(cap)}."
            )
    return None


def cost_per_move(spend_usd: Decimal, moves: int, unpriced_model_calls: int) -> Decimal | None:
    """USD per Move: the spend over the Moves it bought (#33, research design §19).

    ``None`` with no Move to divide by, and when a model call had no price: the spend is then
    incomplete, and a rate from it would look cheaper than it was.
    """
    if moves == 0 or unpriced_model_calls:
        return None
    per_move = (spend_usd / moves).quantize(COST_PRECISION, rounding=ROUND_HALF_UP)
    # A zero at that scale prints as "0E-10": served as a JSON string, it must read "0".
    return per_move if per_move else Decimal(0)


def _usd(amount: Decimal) -> str:
    return f"${amount.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)}"
