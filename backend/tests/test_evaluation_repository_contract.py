"""The Evaluation repository contract (#125): each ``EvaluationRepository`` adapter passes these.

Each test runs once per adapter: the in-memory test double and the PostgreSQL adapter. A stored
Evaluation set is read back exactly as it was given, and a new set never changes an older one.
"""

from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import pytest

from game_seats import START, Seats, in_memory_seats, postgres_seats, queue_one
from in_memory_games import InMemoryGameRepository
from kingsturn.adapters.persistence.database import Database
from kingsturn.domain.evaluations import EvaluatedMove, EvaluationSet
from kingsturn.domain.move_quality import Evaluation, MoveClass, MoveJudgement
from kingsturn.domain.referee import REFEREE_SETTINGS_V1, RefereeSettings
from sql_ports import GamePorts, SqlPorts

AT0 = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)


class Store:
    """An adapter under test, holding Games for its Evaluation sets to belong to."""

    def __init__(self, repository: GamePorts, seats: Seats) -> None:
        self.repository = repository
        self._seats = seats

    def game(self) -> UUID:
        return queue_one(
            self.repository,
            experiment_id=self._seats.experiment_id,
            white=self._seats.white,
            black=self._seats.black,
            start_fen=START,
            queued_at=AT0,
        )


@pytest.fixture(params=["in_memory", "postgres"])
def store(request: pytest.FixtureRequest) -> Store:
    if request.param == "in_memory":
        return Store(InMemoryGameRepository(), in_memory_seats())
    database: Database = request.getfixturevalue("database")
    return Store(SqlPorts(database), postgres_seats(database))


def evaluation(
    game_id: UUID,
    *,
    evaluated_at: datetime = AT0,
    engine: str = "Stockfish 17.1",
    settings: RefereeSettings = REFEREE_SETTINGS_V1,
) -> EvaluationSet:
    """An Evaluation set with every kind of value a stored set holds."""
    moves = (
        EvaluatedMove(
            ply=1,
            color="white",
            move_uci="g2g4",
            best_move_uci="e2e4",
            best_evaluation=Evaluation(centipawns=31),
            second_move_uci="d2d4",
            second_evaluation=Evaluation(centipawns=-12),
            evaluation_after=Evaluation(mate=2),
            judgement=MoveJudgement(
                move_class=MoveClass.BLUNDER,
                winning_chances_before=0.05700842,
                winning_chances_after=-1.0,
                loss=1.05700842,
                centipawn_loss=1000,
                accuracy=0.0,
            ),
        ),
        EvaluatedMove(
            ply=2,
            color="black",
            move_uci="e8f8",
            best_move_uci="e8f8",
            best_evaluation=Evaluation(mate=-3),
            second_move_uci=None,
            second_evaluation=None,
            evaluation_after=Evaluation(mate=0),
            judgement=MoveJudgement(
                move_class=MoveClass.BEST,
                winning_chances_before=-1.0,
                winning_chances_after=-1.0,
                loss=0.0,
                centipawn_loss=0,
                accuracy=100.0,
            ),
        ),
    )
    return EvaluationSet(
        id=uuid4(),
        game_id=game_id,
        engine=engine,
        settings=settings,
        metric_definitions_version="v1",
        evaluated_at=evaluated_at,
        moves=moves,
    )


def test_a_game_without_evaluations_has_none(store: Store) -> None:
    assert store.repository.evaluations(store.game()) == []


def test_an_evaluation_set_is_read_back_exactly_as_stored(store: Store) -> None:
    game_id = store.game()
    stored = evaluation(game_id)

    store.repository.add_evaluation(game_id, stored)

    assert store.repository.evaluations(game_id) == [stored]


def test_a_new_set_is_stored_next_to_the_older_one_without_changing_it(store: Store) -> None:
    game_id = store.game()
    first = evaluation(game_id)
    second = evaluation(
        game_id,
        evaluated_at=AT0 + timedelta(hours=1),
        settings=RefereeSettings(nodes=50_000, hash_mb=16),
        engine="Stockfish 18",
    )

    store.repository.add_evaluation(game_id, first)
    store.repository.add_evaluation(game_id, second)

    assert store.repository.evaluations(game_id) == [first, second]


def test_sets_are_read_oldest_first(store: Store) -> None:
    game_id = store.game()
    later = evaluation(game_id, evaluated_at=AT0 + timedelta(minutes=5))
    earlier = evaluation(game_id, evaluated_at=AT0)

    store.repository.add_evaluation(game_id, later)
    store.repository.add_evaluation(game_id, earlier)

    assert store.repository.evaluations(game_id) == [earlier, later]


def test_a_games_sets_are_its_own(store: Store) -> None:
    one, other = store.game(), store.game()
    stored = evaluation(one)
    store.repository.add_evaluation(one, stored)

    assert store.repository.evaluations(one) == [stored]
    assert store.repository.evaluations(other) == []
