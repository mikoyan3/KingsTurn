"""The side-by-side line diff of two Harness version texts (#28, product design §7: Compare)."""

from dataclasses import fields, replace

from game_seats import in_memory_seats
from kingsturn.domain.harness import HarnessVersion, TurnBudget
from kingsturn.domain.harness_diff import DiffRow, ToolDiff, compare, side_by_side


def test_identical_texts_are_all_the_same_rows() -> None:
    assert side_by_side("a\nb", "a\nb") == [DiffRow("same", "a", "a"), DiffRow("same", "b", "b")]


def test_a_changed_line_sits_beside_its_replacement() -> None:
    before = "You are playing chess.\nThree illegal moves lose.\nGood luck."
    after = "You are playing chess.\nFive illegal moves lose.\nGood luck."

    assert side_by_side(before, after) == [
        DiffRow("same", "You are playing chess.", "You are playing chess."),
        DiffRow("changed", "Three illegal moves lose.", "Five illegal moves lose."),
        DiffRow("same", "Good luck.", "Good luck."),
    ]


def test_removed_and_added_lines_have_an_empty_other_side() -> None:
    assert side_by_side("a\nb\nc", "a\nc\nd") == [
        DiffRow("same", "a", "a"),
        DiffRow("removed", "b", None),
        DiffRow("same", "c", "c"),
        DiffRow("added", None, "d"),
    ]


def test_a_block_replaced_by_more_lines_pairs_what_it_can_and_adds_the_rest() -> None:
    assert side_by_side("x\nold", "x\nnew 1\nnew 2") == [
        DiffRow("same", "x", "x"),
        DiffRow("changed", "old", "new 1"),
        DiffRow("added", None, "new 2"),
    ]


def test_an_empty_text_has_no_lines() -> None:
    assert side_by_side("", "a") == [DiffRow("added", None, "a")]


def test_a_tool_that_no_longer_exists_is_still_compared_after_the_others() -> None:
    v1 = in_memory_seats().white.harness
    old = replace(v1, tools=("retired_tool", "submit_move"))

    assert compare(old, v1).tools == (
        ToolDiff("submit_move", left=True, right=True),
        ToolDiff("retired_tool", left=True, right=False),
    )


def test_every_setting_of_a_harness_version_is_compared() -> None:
    version = in_memory_seats().white.harness

    comparison = compare(version, version)

    compared = {text.field for text in comparison.texts}
    compared |= {setting.field for setting in comparison.settings}
    # Not settings of their own: the id, the Tools (compared one by one) with their preset's name,
    # and the Turn budget, whose limits are compared one by one.
    of_the_version = {f.name for f in fields(HarnessVersion)} - {
        "id",
        "tool_set",
        "tools",
        "turn_budget",
    }
    assert compared == of_the_version | {f.name for f in fields(TurnBudget)}
