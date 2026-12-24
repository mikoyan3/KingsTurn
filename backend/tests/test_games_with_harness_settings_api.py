"""Games through the HTTP API under Harness versions other than the seeded ones: Notes (#23),
Tools chosen one by one and the ``text`` Tool-call protocol (#24).

Each test makes its Harness version and Experiment through the API, has the app's worker play a Game
with the fake Model, and reads it back with ``GET /api/games/{id}``. The Games under the seeded
Harness versions are in ``test_games_api.py``.
"""

from collections.abc import Iterator, Sequence

import pytest

from app_client import AppClient, app_client, draft_from, start_game, versions
from fakes import FakeModelClient, Reply, submit_move, tool_call
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import seed_slice_one
from known_games import FOOLS_MATE
from played_experiment import GPT, LLAMA


@pytest.fixture
def fake() -> FakeModelClient:
    return FakeModelClient()


@pytest.fixture
def api(database: Database, fake: FakeModelClient) -> Iterator[AppClient]:
    seed_slice_one(database)
    with app_client(database, fake) as client:
        yield client


def add_test_experiment(
    api: AppClient,
    harness_name: str,
    *,
    tools: Sequence[str] = ("submit_move",),
    protocol: str = "native",
) -> None:
    """An Experiment whose two Agents play under a copy of native-bare-v1 named ``harness_name``,
    with the given Tools and Tool-call protocol. No seeded Harness version uses the Memory layer or
    the ``text`` protocol."""
    bare = versions(api)[0]
    version = api.post(
        "/api/harness-versions",
        json=draft_from(bare, name=harness_name, tools=list(tools), tool_call_protocol=protocol),
    )
    assert version.status_code == 201, version.text
    experiment = api.post(
        "/api/experiments",
        json={
            "name": f"{harness_name} test",
            "agents": [
                {"model": model, "harness_version_id": version.json()["id"]}
                for model in (GPT, LLAMA)
            ],
        },
    )
    assert experiment.status_code == 201, experiment.text


def test_a_note_is_shown_in_the_same_agents_next_turn_and_served_on_both_turns(
    api: AppClient, fake: FakeModelClient
) -> None:
    add_test_experiment(api, "native-bare-memory-test", tools=("submit_move", "write_note"))
    note = "Plan: push the g-pawn next."
    fake.add(
        Reply(tool_calls=(tool_call("write_note", {"text": note}, "call_note"),)),
        *(submit_move(move) for move in FOOLS_MATE),
    )

    game = start_game(api, harness="native-bare-memory-test")

    white_1, black_1, white_2, black_2 = game["turns"]
    assert white_1["note_written"] == note
    assert white_1["note_truncated"] is False
    assert white_2["note_received"] == note
    assert white_2["turn_message"].endswith(
        "Submit your move with the submit_move tool.\n\n"
        "Your note from your previous turn:\nPlan: push the g-pawn next."
    )
    assert fake.requests[3].messages[1].content == white_2["turn_message"]
    for turn in (white_1, black_1, black_2):
        assert turn["note_received"] is None
        assert "Your note" not in turn["turn_message"]
    for turn in (black_1, white_2, black_2):
        assert turn["note_written"] is None
        assert turn["note_truncated"] is None


def test_a_game_is_played_with_tools_chosen_one_by_one(
    api: AppClient, fake: FakeModelClient
) -> None:
    add_test_experiment(api, "only-try-move", tools=("submit_move", "try_move"))
    fake.add(
        Reply(tool_calls=(tool_call("try_move", {"move": "f3"}, "call_try"),)),
        *(submit_move(move) for move in FOOLS_MATE),
    )

    game = start_game(api, harness="only-try-move")

    assert (game["status"], game["termination"]) == ("finished", "checkmate")
    assert [function.name for function in fake.requests[0].functions] == ["submit_move", "try_move"]
    assert game["turns"][0]["tool_calls"][0]["validity"] == "valid"


def text_block(name: str, arguments: str) -> Reply:
    """A reply holding one tool call block, unclosed as a Provider honouring the stop returns it."""
    return Reply(content=f'<tool_call>\n{{"name": "{name}", "arguments": {arguments}}}\n')


BROKEN_BLOCK = Reply(content='<tool_call>\n{"name": "submit_move", "arguments": {"move": \n')
THREE_MALFORMED_CALLS_FORFEIT = (
    BROKEN_BLOCK,
    text_block("submit_move", '{"move": "f3"}'),
    text_block("submit_move", '{"move": "e5"}'),
    text_block("submit_move", '{"move": "g4"}'),
    BROKEN_BLOCK,
    text_block("get_board", "{}"),
    text_block("submit_move", '"Qh4#"'),
)
"""White's first block is broken and then retried; Black's second Turn makes three Malformed calls
and forfeits."""


def test_a_game_plays_under_the_text_protocol_and_three_malformed_calls_forfeit_it(
    api: AppClient, fake: FakeModelClient
) -> None:
    add_test_experiment(api, "text-bare-test", protocol="text")
    fake.add(*THREE_MALFORMED_CALLS_FORFEIT)

    game = start_game(api, harness="text-bare-test")

    assert (game["status"], game["result"]) == ("finished", "1-0")
    assert game["forfeit_reason"] == "malformed_tool_call_limit"
    assert [turn["move_san"] for turn in game["turns"]] == ["f3", "e5", "g4", None]
    white_1, _, _, black_2 = game["turns"]
    assert [call["validity"] for call in white_1["tool_calls"]] == ["malformed", "valid"]
    assert white_1["tool_calls"][0]["result"] == (
        "Malformed tool call: the tool call block is not valid JSON."
    )
    assert white_1["malformed_tool_calls"] == 1
    assert black_2["outcome"] == "forfeit"
    assert black_2["malformed_tool_calls"] == 3
    assert [call["name"] for call in black_2["tool_calls"]] == ["", "", "submit_move"]


def test_under_the_text_protocol_no_function_is_offered_and_generation_stops_at_the_block_end(
    api: AppClient, fake: FakeModelClient
) -> None:
    add_test_experiment(api, "text-bare-request-test", protocol="text")
    fake.add(*THREE_MALFORMED_CALLS_FORFEIT)

    start_game(api, harness="text-bare-request-test")

    assert [(request.functions, request.stop) for request in fake.requests] == [
        ((), ("</tool_call>",))
    ] * len(THREE_MALFORMED_CALLS_FORFEIT)


def test_under_the_text_protocol_the_reply_text_is_the_words_before_the_block(
    api: AppClient, fake: FakeModelClient
) -> None:
    """The block is the tool call, served as one; only the words the Model wrote before it are its
    reply text (#210). A reply that is only a block has none."""
    add_test_experiment(api, "text-bare-words-test", protocol="text")
    fake.add(
        Reply(
            content='The f-pawn first.\n<tool_call>\n{"name": "submit_move", "arguments": '
            '{"move": "f3"}}\n'
        ),
        *(text_block("submit_move", f'{{"move": "{move}"}}') for move in FOOLS_MATE[1:]),
    )

    game = start_game(api, harness="text-bare-words-test")

    assert [turn["model_calls"][0]["reply_text"] for turn in game["turns"]] == [
        "The f-pawn first.",
        None,
        None,
        None,
    ]
