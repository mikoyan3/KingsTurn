"""Evaluating a finished Game with the Referee (#125): the evaluate-a-Game seam.

A Game is played to its end on the in-memory Game repository with the fake Model, then evaluated
with a scripted fake Referee. The real Stockfish is exercised at the HTTP seam
(``test_evaluations_api.py``).
"""

import asyncio
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from uuid import UUID

import chess
import pytest

from fakes import FakeModelClient, FakeReferee, submit_move
from game_seats import START, in_memory_seats, queue_one
from in_memory_games import InMemoryGameRepository
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.application.game_evaluation import GameEvaluator, GameNotEvaluable
from kingsturn.application.game_worker import GameWorker
from kingsturn.domain.move_quality import EngineLine, MoveClass, Score
from kingsturn.domain.referee import REFEREE_SETTINGS_V1, RefereeSettings

FOOLS_MATE_UCI = ["f2f3", "e7e5", "g2g4", "d8h4"]
EVALUATED_AT = datetime(2026, 12, 7, 12, tzinfo=UTC)


def fen_after(*moves: str) -> str:
    board = chess.Board()
    for move in moves:
        board.push_uci(move)
    return board.fen()


def cp(value: int) -> Score:
    return Score(centipawns=value)


# The Referee's lines for each position of Fool's Mate before the mate, from the mover's view.
FOOLS_MATE_LINES = {
    fen_after(): (EngineLine("e2e4", cp(30)), EngineLine("d2d4", cp(25))),
    fen_after("f2f3"): (EngineLine("e7e5", cp(60)), EngineLine("d7d5", cp(55))),
    fen_after("f2f3", "e7e5"): (EngineLine("e2e4", cp(-50)), EngineLine("d2d4", cp(-55))),
    fen_after("f2f3", "e7e5", "g2g4"): (
        EngineLine("d8h4", Score(mate=1)),
        EngineLine("b8c6", cp(300)),
    ),
}


class Played:
    """A Game repository with Games played to their end by the fake Model."""

    def __init__(self) -> None:
        self.games = InMemoryGameRepository()
        self._seats = in_memory_seats()

    def game(self, moves: list[str]) -> UUID:
        game_id = queue_one(
            self.games,
            experiment_id=self._seats.experiment_id,
            white=self._seats.white,
            black=self._seats.black,
            start_fen=START,
            queued_at=EVALUATED_AT,
        )
        worker = GameWorker(
            self.games,
            model_client=FakeModelClient(submit_move(m) for m in moves),
            tool_server=McpToolServer(),
            now=lambda: EVALUATED_AT,
        )
        asyncio.run(worker.run_once())
        return game_id

    def evaluator(
        self, referee: FakeReferee, now: Callable[[], datetime] = lambda: EVALUATED_AT
    ) -> GameEvaluator:
        return GameEvaluator(self.games, self.games, referee, now=now)


@pytest.fixture
def played() -> Played:
    return Played()


def test_every_move_of_a_finished_game_is_judged_from_the_referees_lines(played: Played) -> None:
    game_id = played.game(FOOLS_MATE_UCI)
    referee = FakeReferee(FOOLS_MATE_LINES)

    evaluation = asyncio.run(played.evaluator(referee).evaluate(game_id))

    assert [move.move_uci for move in evaluation.moves] == FOOLS_MATE_UCI
    assert [move.judgement.move_class for move in evaluation.moves] == [
        MoveClass.INACCURACY,  # W(30) - W(-60) = 0.165
        MoveClass.BEST,  # the top move, its second line only 5 cp worse
        MoveClass.BLUNDER,  # W(-50) - (-1): it allows mate in one
        MoveClass.GREAT,  # mate in one, while the second line is only +300
    ]
    assert [move.best_move_uci for move in evaluation.moves] == ["e2e4", "e7e5", "e2e4", "d8h4"]
    # The mate needs no search: the position after it is checkmate.
    assert evaluation.moves[-1].score_after == Score(mate=0)
    assert evaluation.moves[-1].judgement.winning_chances_after == 1.0
    assert len(referee.analysed) == 4


def test_an_evaluation_records_its_referee_settings_engine_and_metric_definitions(
    played: Played,
) -> None:
    game_id = played.game(FOOLS_MATE_UCI)
    settings = RefereeSettings(nodes=20_000, hash_mb=16)

    evaluation = asyncio.run(
        played.evaluator(FakeReferee(FOOLS_MATE_LINES)).evaluate(game_id, settings)
    )

    assert evaluation.settings == settings
    assert evaluation.engine == FakeReferee.ENGINE
    assert evaluation.metric_definitions_version == "v1"
    assert evaluation.evaluated_at == EVALUATED_AT


def test_the_referee_searches_with_the_settings_it_is_given(played: Played) -> None:
    game_id = played.game(FOOLS_MATE_UCI)
    referee = FakeReferee(FOOLS_MATE_LINES)

    asyncio.run(played.evaluator(referee).evaluate(game_id))

    assert {settings for _, settings in referee.analysed} == {REFEREE_SETTINGS_V1}


def test_referee_settings_v1_are_one_thread_a_million_nodes_64_mb_hash_and_two_lines() -> None:
    assert RefereeSettings(nodes=1_000_000, hash_mb=64, threads=1, multipv=2) == REFEREE_SETTINGS_V1


def test_totals_are_given_per_agent_and_for_the_whole_game(played: Played) -> None:
    game_id = played.game(FOOLS_MATE_UCI)

    evaluation = asyncio.run(played.evaluator(FakeReferee(FOOLS_MATE_LINES)).evaluate(game_id))

    white, black, game = (
        evaluation.totals(chess.WHITE),
        evaluation.totals(chess.BLACK),
        evaluation.totals(),
    )
    assert (white.moves, black.moves, game.moves) == (2, 2, 4)
    assert white.class_counts[MoveClass.BLUNDER] == 1
    assert black.class_counts[MoveClass.GREAT] == 1
    assert black.average_centipawn_loss == 5.0  # e5: +60 to +50, then the mate: (10 + 0) / 2


def test_the_evaluation_is_stored_and_read_back_with_the_games_earlier_ones(
    played: Played,
) -> None:
    game_id = played.game(FOOLS_MATE_UCI)
    minutes = iter(range(60))
    evaluator = played.evaluator(
        FakeReferee(FOOLS_MATE_LINES),
        now=lambda: EVALUATED_AT + timedelta(minutes=next(minutes)),
    )

    first = asyncio.run(evaluator.evaluate(game_id))
    second = asyncio.run(evaluator.evaluate(game_id, RefereeSettings(nodes=50_000, hash_mb=16)))

    assert played.games.evaluations(game_id) == [first, second]
    assert first.id != second.id


def test_a_game_that_is_not_finished_is_not_evaluated(played: Played) -> None:
    seats = in_memory_seats()
    queued = queue_one(
        played.games,
        experiment_id=seats.experiment_id,
        white=seats.white,
        black=seats.black,
        start_fen=START,
        queued_at=EVALUATED_AT,
    )

    with pytest.raises(GameNotEvaluable):
        asyncio.run(played.evaluator(FakeReferee({})).evaluate(queued))


def test_an_unknown_game_is_not_evaluated(played: Played) -> None:
    with pytest.raises(GameNotEvaluable):
        asyncio.run(played.evaluator(FakeReferee({})).evaluate(UUID(int=42)))


def test_a_forfeited_turn_has_no_move_to_judge(played: Played) -> None:
    # White plays f3; Black submits three illegal moves and forfeits (Turn budget: 3).
    game_id = played.game(["f2f3", "Ke2", "Ke2", "Ke2"])

    evaluation = asyncio.run(played.evaluator(FakeReferee(FOOLS_MATE_LINES)).evaluate(game_id))

    assert [move.move_uci for move in evaluation.moves] == ["f2f3"]
    assert evaluation.moves[0].score_after == cp(60)  # Black's best line after f3


def test_a_position_where_a_draw_can_be_claimed_is_a_draw_without_a_search(
    played: Played,
) -> None:
    # The knights go out and back twice. After the 7th Move, Black's Ng8 would bring the start
    # position a third time, so a draw can be claimed and KingsTurn ends the Game there.
    shuffle = ["g1f3", "g8f6", "f3g1", "f6g8"] * 2
    game_id = played.game(shuffle)
    lines = {}
    board = chess.Board()
    for move in shuffle:
        lines[board.fen()] = (EngineLine(move, cp(20)), EngineLine("e2e4", cp(10)))
        board.push_uci(move)
    referee = FakeReferee(lines)

    evaluation = asyncio.run(played.evaluator(referee).evaluate(game_id))

    assert len(evaluation.moves) == 7
    assert evaluation.moves[-1].score_after == cp(0)
    assert len(referee.analysed) == 7
