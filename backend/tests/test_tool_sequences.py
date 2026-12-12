"""Tool sequences (#32): ranking an Agent's sequences, through ``experiment_results``.

The repository is an in-memory fake, so the sequence counts can be set directly: the API test
(``test_experiment_results_api.py``) covers how they are read from the database.
"""

from dataclasses import replace
from uuid import UUID

from kingsturn.application.experiment_results import ToolSequence, experiment_results
from kingsturn.application.ports.experiment_results import (
    NO_PLAY,
    AgentPlay,
    ExperimentAgent,
    ResultsInputs,
)

EXPERIMENT = UUID(int=1)
AGENT = ExperimentAgent(UUID(int=2), "Agent", "gpt-test")


class InMemoryResults:
    def __init__(self, play: AgentPlay) -> None:
        self._play = play

    def results_inputs(self, experiment_id: UUID) -> ResultsInputs | None:
        return ResultsInputs(
            agents=(AGENT,),
            games=(),
            play={AGENT.id: self._play},
            move_quality={},
            games_awaiting_evaluation=0,
            judged_moves=(),
        )


def sequences(turns: int, counted: dict[tuple[str, ...], int]) -> tuple[ToolSequence, ...]:
    play = replace(NO_PLAY, turns=turns, tool_sequences=counted)
    [row] = experiment_results(InMemoryResults(play), EXPERIMENT).leaderboard
    return row.tool_sequences


def test_turns_without_a_tool_call_count_as_the_empty_sequence() -> None:
    assert sequences(3, {("submit_move",): 2}) == (
        ToolSequence(("submit_move",), 2),
        ToolSequence((), 1),
    )


def test_ties_are_broken_by_name() -> None:
    assert sequences(2, {("submit_move",): 1, ("get_board", "submit_move"): 1}) == (
        ToolSequence(("get_board", "submit_move"), 1),
        ToolSequence(("submit_move",), 1),
    )


def test_only_the_five_most_common_are_listed() -> None:
    # tool_6 in 6 Turns, ..., tool_1 in 1 Turn.
    counted: dict[tuple[str, ...], int] = {(f"tool_{n}",): n for n in range(1, 7)}

    listed = sequences(21, counted)

    assert [s.tools for s in listed] == [(f"tool_{n}",) for n in (6, 5, 4, 3, 2)]
