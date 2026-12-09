"""Spending caps (#27, research design §9): may the next queued Game start?

The worker asks before every claim; ``GET /api/queue`` asks to show why nothing starts. The check
reads the next queued Game from the Game queue, the spend so far and the Agents' measured cost per
Turn from the spend repository, the Experiment's cap from the configuration, and leaves the
arithmetic to ``domain/spending.py``. Asked only between Games, so a Game being played is never cut
off: the worst overshoot is that one Game.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from decimal import Decimal

from kingsturn.application.ports.games import (
    ConfigurationRepository,
    ExperimentReadModel,
    GameQueue,
    SpendRepository,
)
from kingsturn.domain.games import GameSeats
from kingsturn.domain.pricing import CURRENT_PRICE_TABLE, PriceTable, total_cost
from kingsturn.domain.spending import check_spending_caps, estimate_game_cost


@dataclass(frozen=True)
class SpendEstimate:
    """What planned Games are estimated to cost, against the spend so far and the caps (#27).

    ``estimate_usd`` is ``None`` when a Game cannot be estimated (a Model without a price).
    ``within_caps`` says whether the spend so far plus the estimate stays within both caps: if
    not, the queue will be held before the last of these Games, at the latest.
    """

    games: int
    estimate_usd: Decimal | None
    price_table_version: str
    experiment_spend_usd: Decimal
    experiment_cap_usd: Decimal
    global_spend_usd: Decimal
    global_cap_usd: Decimal

    @property
    def within_caps(self) -> bool:
        if self.estimate_usd is None:
            return False
        return (
            self.experiment_spend_usd + self.estimate_usd <= self.experiment_cap_usd
            and self.global_spend_usd + self.estimate_usd <= self.global_cap_usd
        )


@dataclass(frozen=True)
class NextGameCheck:
    """The next queued Game, checked: ``held_reason`` says why it must not start, if it must not."""

    held_reason: str | None


class SpendingGuard:
    """Holds the queue when the next Game could break the Experiment's or the global cap."""

    def __init__(
        self,
        queue: GameQueue,
        spend: SpendRepository,
        configuration: ConfigurationRepository,
        *,
        global_cap_usd: Decimal,
        price_table: PriceTable = CURRENT_PRICE_TABLE,
    ) -> None:
        self._queue = queue
        self._spend = spend
        self._configuration = configuration
        self._global_cap_usd = global_cap_usd
        self._price_table = price_table

    def held_reason(self) -> str | None:
        """Why the next queued Game must not start, or ``None`` if it may (or none is queued).

        The queue is held as a whole: the Games behind it wait too, so they are still played in
        the order they were queued (ADR-0026).
        """
        check = self.check_next()
        return None if check is None else check.held_reason

    def estimate(
        self, experiment: ExperimentReadModel, planned: Sequence[GameSeats]
    ) -> SpendEstimate:
        """The pre-start estimate for ``planned`` Games of ``experiment`` (#27).

        Each Game is estimated like the worker's check: from the Agents' measured cost per Turn
        where they have played, else from a typical Turn priced with the Price table.
        """
        agent_ids = {agent.id for seats in planned for agent in (seats.white, seats.black)}
        measured = self._spend.measured_cost_per_turn(agent_ids)
        costs = [
            estimate_game_cost(
                seats.white,
                seats.black,
                measured_cost_per_turn=measured,
                price_table=self._price_table,
            )
            for seats in planned
        ]
        return SpendEstimate(
            games=len(planned),
            estimate_usd=total_cost(costs),
            price_table_version=self._price_table.version,
            experiment_spend_usd=self._spend.spend_usd(experiment.id),
            experiment_cap_usd=experiment.spending_cap_usd,
            global_spend_usd=self._spend.spend_usd(),
            global_cap_usd=self._global_cap_usd,
        )

    def check_next(self) -> "NextGameCheck | None":
        """Check the next queued Game against the caps; ``None`` if no Game is queued.

        The worker claims only after a check that saw a Game: a Game queued after the check is
        queued behind the one checked, so the claim never takes a Game nobody checked. (With
        several workers another one could claim the checked Game first; the worker lock allows
        one at a time, ADR-0034.)
        """
        seats = self._queue.next_queued()
        if seats is None:
            return None
        return NextGameCheck(self._reason(seats))

    def _reason(self, seats: GameSeats) -> str | None:
        experiment = self._configuration.get_experiment(seats.experiment_id)
        if experiment is None:  # a Game's Experiment always exists (foreign key)
            return "The next Game's Experiment does not exist."
        measured = self._spend.measured_cost_per_turn([seats.white.id, seats.black.id])
        return check_spending_caps(
            estimate=estimate_game_cost(
                seats.white,
                seats.black,
                measured_cost_per_turn=measured,
                price_table=self._price_table,
            ),
            experiment_spend=self._spend.spend_usd(seats.experiment_id),
            experiment_cap=experiment.spending_cap_usd,
            global_spend=self._spend.spend_usd(),
            global_cap=self._global_cap_usd,
        )
