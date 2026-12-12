"""An Experiment's Cost tab from one snapshot of the stored cost (#33, review finding).

The repository returns one tally per Game and Agent, read in one statement; the application folds
it into the Agent rows, the Game rows and the total. Rows read in separate statements could see
different Turns while a Game is being played, and then the Agent rows would not add up to the
total. Folding one snapshot makes them add up by construction.
"""

from collections.abc import Mapping
from decimal import Decimal
from uuid import UUID, uuid4

from game_seats import in_memory_seats
from kingsturn.application.ports.experiments import GameSummary
from kingsturn.application.ports.games import ExperimentReadModel
from kingsturn.application.ports.spending import CostTally
from kingsturn.application.spending_report import experiment_cost
from kingsturn.domain.games import GameStatus

SEATS = in_memory_seats()
WHITE, BLACK = SEATS.white, SEATS.black
G1, G2, G3 = uuid4(), uuid4(), uuid4()


def tally(spend: str, turns: int, moves: int, unpriced: int = 0) -> CostTally:
    return CostTally(
        spend_usd=Decimal(spend),
        model_calls=turns,
        unpriced_model_calls=unpriced,
        turns=turns,
        moves=moves,
    )


def game(game_id: UUID, status: GameStatus) -> GameSummary:
    return GameSummary(
        id=game_id,
        white_agent_id=WHITE.id,
        white_agent_name=WHITE.name,
        white_agent_model=WHITE.model,
        black_agent_id=BLACK.id,
        black_agent_name=BLACK.name,
        black_agent_model=BLACK.model,
        status=status,
        result=None,
        termination=None,
    )


class Configuration:
    def get_experiment(self, experiment_id: UUID) -> ExperimentReadModel | None:
        return ExperimentReadModel(id=experiment_id, name="E", agents=(WHITE, BLACK))


class Experiments:
    def list_games(self, experiment_id: UUID) -> list[GameSummary] | None:
        return [
            game(G1, GameStatus.FINISHED),
            game(G2, GameStatus.ABORTED),
            game(G3, GameStatus.QUEUED),
        ]


class Spend:
    def cost_by_game_and_agent(self, experiment_id: UUID) -> Mapping[tuple[UUID, UUID], CostTally]:
        return {
            (G1, WHITE.id): tally("0.30", turns=3, moves=3),
            (G1, BLACK.id): tally("0.20", turns=3, moves=2),
            (G2, WHITE.id): tally("0.10", turns=1, moves=0, unpriced=1),
        }


def test_agent_game_and_total_rows_are_folded_from_one_tally() -> None:
    cost = experiment_cost(
        Configuration(),  # type: ignore[arg-type]  # fakes only the one read the fold uses
        Experiments(),  # type: ignore[arg-type]  # fakes only the one read the fold uses
        Spend(),  # type: ignore[arg-type]  # fakes only the one read the fold uses
        SEATS.experiment_id,
    )

    assert [(row.agent.id, row.tally) for row in cost.agents] == [
        (WHITE.id, tally("0.40", turns=4, moves=3, unpriced=1)),
        (BLACK.id, tally("0.20", turns=3, moves=2)),
    ]
    assert [(row.game.id, row.tally.spend_usd, row.tally.moves) for row in cost.games] == [
        (G1, Decimal("0.50"), 5),
        (G2, Decimal("0.10"), 0),
        (G3, Decimal(0), 0),
    ]
    assert cost.total == tally("0.60", turns=7, moves=5, unpriced=1)
    assert sum(row.tally.spend_usd for row in cost.agents) == cost.total.spend_usd
    assert (cost.games[0].cost_per_move_usd, cost.agents[0].cost_per_move_usd) == (
        Decimal("0.1"),
        None,  # an unpriced call: the spend is incomplete
    )
