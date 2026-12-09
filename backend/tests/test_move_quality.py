"""Move quality metrics v1 (seam 2): Winning chances, move classes, Accuracy and centipawn loss.

Expected values are worked by hand from the formulas in docs/thesis/experiments.md ("Metric
definitions"), never recomputed the way the code does.
"""

import pytest

from kingsturn.domain.move_quality import (
    EngineLine,
    Evaluation,
    MoveClass,
    MoveJudgement,
    class_for_loss,
    judge_move,
    totals,
    winning_chances,
)


@pytest.mark.parametrize(
    ("evaluation", "expected"),
    [
        (Evaluation(centipawns=0), 0.0),
        # 2 / (1 + e^(-0.368208)) - 1 = 0.18205...
        (Evaluation(centipawns=100), 0.18205),
        (Evaluation(centipawns=-100), -0.18205),
        # 2 / (1 + e^(-3.68208)) - 1 = 0.95089...
        (Evaluation(centipawns=1000), 0.95089),
        # Lichess caps an Evaluation at ±1000 centipawns before converting it.
        (Evaluation(centipawns=5000), 0.95089),
        (Evaluation(centipawns=-5000), -0.95089),
    ],
)
def test_winning_chances_follow_the_lichess_curve(evaluation: Evaluation, expected: float) -> None:
    assert winning_chances(evaluation) == pytest.approx(expected, abs=1e-5)


@pytest.mark.parametrize(
    ("evaluation", "expected"),
    [
        (Evaluation(mate=1), 1.0),  # the side to move mates in one
        (Evaluation(mate=12), 1.0),
        (Evaluation(mate=-3), -1.0),  # the side to move is mated in three
        (Evaluation(mate=0), -1.0),  # the side to move is checkmated
    ],
)
def test_a_mate_evaluation_is_a_whole_win_or_loss(evaluation: Evaluation, expected: float) -> None:
    assert winning_chances(evaluation) == expected


@pytest.mark.parametrize(
    ("loss", "expected"),
    [
        (0.30, MoveClass.BLUNDER),
        (0.95, MoveClass.BLUNDER),
        (0.2999, MoveClass.MISTAKE),
        (0.20, MoveClass.MISTAKE),
        (0.1999, MoveClass.INACCURACY),
        (0.10, MoveClass.INACCURACY),
        (0.0999, MoveClass.GOOD),
        (0.0, MoveClass.GOOD),
        # A move can do better than the Referee expected (the next position's search finds more).
        (-0.05, MoveClass.GOOD),
    ],
)
def test_a_move_is_classed_by_the_winning_chances_it_loses(
    loss: float, expected: MoveClass
) -> None:
    assert class_for_loss(loss) is expected


def cp(value: int) -> Evaluation:
    return Evaluation(centipawns=value)


def test_a_move_that_throws_away_a_level_position_is_a_blunder() -> None:
    # Before: the Referee's best line keeps +50 for the mover. After the played move the opponent,
    # now to move, stands at +250, i.e. -250 for the mover.
    judged = judge_move(
        lines=(EngineLine("e2e4", cp(50)), EngineLine("d2d4", cp(40))),
        played_uci="g2g4",
        after=cp(250),
    )

    assert judged.move_class is MoveClass.BLUNDER
    assert judged.winning_chances_before == pytest.approx(0.09179, abs=1e-5)
    assert judged.winning_chances_after == pytest.approx(-0.43030, abs=1e-5)
    assert judged.loss == pytest.approx(0.52209, abs=1e-5)
    assert judged.centipawn_loss == 300
    # 103.1668 * e^(-0.0435442 * 26.104) - 3.1669 + 1 = 30.937
    assert judged.accuracy == pytest.approx(30.937, abs=1e-3)


def test_letting_a_forced_mate_slip_to_plus_five_hundred_is_a_mistake() -> None:
    judged = judge_move(
        lines=(EngineLine("h5f7", Evaluation(mate=2)), EngineLine("h5h7", cp(500))),
        played_uci="h5h7",
        after=cp(-500),
    )

    assert judged.winning_chances_before == 1.0
    assert judged.loss == pytest.approx(0.27386, abs=1e-5)  # 1 - W(500)
    assert judged.move_class is MoveClass.MISTAKE
    # A mate counts as 1000 centipawns: 1000 - 500.
    assert judged.centipawn_loss == 500
    assert judged.accuracy == pytest.approx(54.665, abs=1e-3)


def test_a_checkmating_move_wins_everything() -> None:
    judged = judge_move(
        lines=(EngineLine("d8h4", Evaluation(mate=1)), EngineLine("d8d7", cp(30))),
        played_uci="d8h4",
        after=Evaluation(mate=0),  # the opponent is checkmated
    )

    assert judged.winning_chances_after == 1.0
    assert judged.loss == 0.0
    assert judged.centipawn_loss == 0
    assert judged.accuracy == 100.0


def test_centipawn_loss_is_capped_at_one_thousand_per_move() -> None:
    judged = judge_move(
        lines=(EngineLine("a1a8", cp(900)), EngineLine("a1a7", cp(800))),
        played_uci="h1h2",
        after=cp(900),
    )

    assert judged.centipawn_loss == 1000


def test_a_move_better_than_expected_loses_nothing_and_is_fully_accurate() -> None:
    judged = judge_move(
        lines=(EngineLine("e2e4", cp(20)), EngineLine("d2d4", cp(15))),
        played_uci="c2c4",
        after=cp(-60),
    )

    assert judged.loss < 0
    assert judged.move_class is MoveClass.GOOD
    assert judged.centipawn_loss == 0
    assert judged.accuracy == 100.0


def test_the_referees_top_move_is_best_when_the_second_line_is_close() -> None:
    judged = judge_move(
        lines=(EngineLine("e2e4", cp(30)), EngineLine("d2d4", cp(20))),
        played_uci="e2e4",
        after=cp(-20),
    )

    assert judged.move_class is MoveClass.BEST


def test_the_top_move_is_great_when_the_second_line_loses_at_least_point_two() -> None:
    # W(0) - W(-111) = 0.2016: every other move loses at least 0.20.
    judged = judge_move(
        lines=(EngineLine("f3e5", cp(0)), EngineLine("f3g5", cp(-111))),
        played_uci="f3e5",
        after=cp(0),
    )

    assert judged.move_class is MoveClass.GREAT


def test_the_top_move_is_only_best_when_the_second_line_loses_just_under_point_two() -> None:
    # W(0) - W(-111) = 0.2016 would be Great; W(0) - W(-110) = 0.1998 is not.
    judged = judge_move(
        lines=(EngineLine("f3e5", cp(0)), EngineLine("f3g5", cp(-110))),
        played_uci="f3e5",
        after=cp(0),
    )

    assert judged.move_class is MoveClass.BEST


def test_the_only_legal_move_is_best_never_great() -> None:
    judged = judge_move(
        lines=(EngineLine("e8f8", cp(-300)),),
        played_uci="e8f8",
        after=cp(300),
    )

    assert judged.move_class is MoveClass.BEST


def test_the_top_move_stays_best_even_when_the_next_search_thinks_less_of_it() -> None:
    # Decided 2026-12-07 (#125): the class of a top move is decided by which move was played.
    judged = judge_move(
        lines=(EngineLine("e2e4", cp(0)), EngineLine("d2d4", cp(-10))),
        played_uci="e2e4",
        after=cp(150),
    )

    assert judged.loss >= 0.10
    assert judged.move_class is MoveClass.BEST


def judgement(move_class: MoveClass, accuracy: float, centipawn_loss: int) -> MoveJudgement:
    return MoveJudgement(
        move_class=move_class,
        winning_chances_before=0.0,
        winning_chances_after=0.0,
        loss=0.0,
        centipawn_loss=centipawn_loss,
        accuracy=accuracy,
    )


def test_totals_average_accuracy_and_centipawn_loss_and_count_each_class() -> None:
    summary = totals(
        [
            judgement(MoveClass.BEST, 100.0, 0),
            judgement(MoveClass.BLUNDER, 20.0, 400),
            judgement(MoveClass.GOOD, 90.0, 20),
            judgement(MoveClass.BEST, 100.0, 0),
        ]
    )

    assert summary.moves == 4
    assert summary.accuracy == pytest.approx(77.5)  # (100 + 20 + 90 + 100) / 4
    assert summary.average_centipawn_loss == pytest.approx(105.0)  # 420 / 4
    assert summary.class_counts[MoveClass.BEST] == 2
    assert summary.class_counts[MoveClass.BLUNDER] == 1
    assert summary.class_counts[MoveClass.GOOD] == 1
    assert summary.class_counts[MoveClass.GREAT] == 0


def test_totals_of_no_moves_have_no_averages() -> None:
    summary = totals([])

    assert summary.moves == 0
    assert summary.accuracy is None
    assert summary.average_centipawn_loss is None
    assert all(count == 0 for count in summary.class_counts.values())
