"""Slice 1 through the HTTP API: two Agents play a Game with the fake Model (#18).

These are smoke tests of the HTTP adapter: the served JSON of a Game (pinned byte for byte by the
golden test, #105), its cost as a decimal string, the lifecycle a client sees, and the error
statuses. The trace itself (every Turn, model call, tool call and event field, the NUL replacement,
the totals and the unknown-cost rule) is tested at the Game repository port, in
``test_game_repository_contract.py`` and ``test_game_read_model_postgres.py`` (#105). The Turn rules
(Illegal move attempts and Forfeits, Malformed tool calls, skipped calls, reminders, transient
failures, aborts) are tested at the ``play_turn`` seam in ``test_turn_rules.py``.

Each test starts a Game with ``POST /api/games`` (it is queued; the app's worker plays it, #66),
waits until the Game is over, and reads it back with ``GET /api/games/{id}``. The fake Model is
scripted per model call; Turns alternate White, Black, so one script serves both Agents.
"""

import json
import logging
from collections.abc import Iterator, Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import chess
import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from app_client import (
    HARNESS_DRAFT_FIELDS,
    AppClient,
    app_client,
    post_game,
    read_game,
    seeded,
    start_game,
    wait_until_over,
)
from fakes import FakeModelClient, GatedModelClient, Reply, submit_move, tool_call
from game_seats import queue_one
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import (
    SqlConfigurationRepository,
    SqlGameRepository,
)
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.adapters.persistence.tables import AgentRow, ExperimentRow
from kingsturn.application.ports.model_client import TransientFailure
from known_games import FOOLS_MATE

SEED = 7
"""Every Game these tests queue gets this sampling seed, so the served JSON is reproducible."""
GOLDEN_GAME = Path(__file__).parent / "fixtures" / "golden" / "game_every_field_family.json"


@pytest.fixture
def fake() -> FakeModelClient:
    return FakeModelClient()


def api_client(database: Database, fake: FakeModelClient, **dependencies: Any) -> AppClient:
    """The seeded app, playing with ``fake`` and giving every Game the sampling seed ``SEED``."""
    seed_slice_one(database)
    return app_client(database, fake, seed_source=lambda: SEED, **dependencies)


@pytest.fixture
def api(database: Database, fake: FakeModelClient) -> Iterator[AppClient]:
    with api_client(database, fake) as client:
        yield client


def golden_game_json(body: str) -> str:
    """The served Game JSON as text, with only the values that vary per run replaced.

    The Game's ``id`` and its two timestamps are replaced by placeholders. Everything else is
    compared as served: the key order, every value, every Turn and call in its order.
    """
    game = json.loads(body)
    game.update(id="<game id>", started_at="<timestamp>", finished_at="<timestamp>")
    return json.dumps(game, indent=2, ensure_ascii=False) + "\n"


# --- the served JSON, byte for byte (characterization, #105) ------------------------------------


def test_a_game_covering_every_trace_field_family_is_served_exactly_as_before(
    fake: FakeModelClient, database: Database
) -> None:
    """Characterization: ``GET /api/games/{id}`` must keep serving this JSON byte for byte (#105).

    The Game covers every field family: a malformed call (T1), an Illegal move attempt with its
    kind (T1), an accepted move with a Notation mismatch (T4), a transient failure event (T2),
    a NUL replaced in a tool call and in an event (T3, T2), and an unpriced Model (Black), so its
    Turns and the Game have no total while White's calls are priced. The only values normalised
    are the Game's id and timestamps (``golden_game_json``). The Spending caps are off: they
    refuse a Game whose cost cannot be estimated, as an unpriced Model's cannot (#27).
    """
    with api_client(database, fake, spending_caps=False) as api:
        with database.engine.begin() as connection:
            connection.execute(
                text("UPDATE agents SET model = 'unpriced-model' WHERE model LIKE 'Llama%'")
            )
        fake.add(
            Reply(tool_calls=(tool_call("no_such_tool", {}),)),  # T1 white: malformed
            submit_move("e5"),  # T1 white: piece cannot move there
            submit_move("f3"),  # T1 white: accepted
            Reply(
                tool_calls=(tool_call("submit_move", {"move": "e5"}),),
                transient_failures=(
                    TransientFailure(
                        message="HTTP 429: rate\x00 limited",
                        status_code=429,
                        retry_after_seconds=1.0,
                        latency_ms=3,
                        raw_response='{"error": {"code": "429"}}',
                    ),
                ),
            ),  # T2 black: one transient failure, then accepted
            submit_move("g4\x00"),  # T3 white: unreadable, NUL in the echoed text
            submit_move("g4"),  # T3 white: accepted
            submit_move("Qxh4#"),  # T4 black: accepted, the capture sign is wrong
        )
        created = post_game(api)
        wait_until_over(api, created["id"])
        body = api.get(f"/api/games/{created['id']}").text

        assert fake.remaining == 0
        assert golden_game_json(body) == GOLDEN_GAME.read_text(encoding="utf-8")


# --- seeded configuration ----------------------------------------------------------------------


def test_the_seeded_experiment_has_two_agents_on_the_native_bare_harness(api: AppClient) -> None:
    experiment = seeded(api)

    assert [agent["model"] for agent in experiment["agents"]] == [
        "gpt-4.1-mini",
        "Llama-3.3-70B-Instruct",
    ]
    harness = experiment["agents"][0]["harness_version"]
    assert harness["name"] == "native-bare-v1"
    assert harness["tool_set"] == "bare"
    assert harness["tools"] == ["submit_move"]
    assert harness["tool_call_protocol"] == "native"
    assert harness["turn_budget"] == {
        "max_model_calls": 15,
        "max_output_tokens": 8000,
        "max_illegal_move_attempts": 3,
        "max_malformed_tool_calls": 3,
        "max_note_chars": 500,
    }


def test_native_bare_v2_allows_five_illegal_move_attempts_and_v1_is_unchanged(
    api: AppClient,
) -> None:
    harnesses = {
        agent["harness_version"]["name"]: agent["harness_version"]
        for experiment in api.get("/api/experiments").json()
        for agent in experiment["agents"]
    }

    v1, v2 = harnesses["native-bare-v1"], harnesses["native-bare-v2"]
    assert v1["turn_budget"]["max_illegal_move_attempts"] == 3
    assert "Three illegal moves in one turn lose the game." in v1["system_prompt"]
    assert v2["turn_budget"]["max_illegal_move_attempts"] == 5
    assert "Five illegal moves in one turn lose the game." in v2["system_prompt"]
    assert "Three illegal moves" not in v2["system_prompt"]


def test_seeding_twice_changes_nothing(api: AppClient, database: Database) -> None:
    seed_slice_one(database)

    assert len(api.get("/api/experiments").json()) == 2


# --- queued, running, finished (#66) ------------------------------------------------------------


def test_a_game_is_queued_then_runs_then_finishes_and_its_turns_are_readable_meanwhile(
    database: Database, fake: FakeModelClient
) -> None:
    seed_slice_one(database)
    gated = GatedModelClient(fake)
    fake.add(*(submit_move(move) for move in FOOLS_MATE))
    with app_client(database, gated) as api:
        created = post_game(api)

        # The POST answered while the worker was still waiting for the Model.
        assert created["status"] == "queued"
        gated.wait_for_call()
        game = read_game(api, created["id"])
        assert (game["status"], game["turns"], game["result"]) == ("running", [], None)

        gated.release()
        gated.wait_for_call()  # the second Turn has started: the first is already stored
        game = read_game(api, created["id"])
        assert game["status"] == "running"
        assert [turn["move_san"] for turn in game["turns"]] == ["f3"]

        gated.release(3)
        game = wait_until_over(api, created["id"])
        assert (game["status"], game["result"]) == ("finished", "0-1")
        assert [turn["move_san"] for turn in game["turns"]] == FOOLS_MATE


def test_a_running_game_serves_the_tool_calls_of_its_turn_in_progress(
    database: Database, fake: FakeModelClient
) -> None:
    seed_slice_one(database)
    gated = GatedModelClient(fake)
    fake.add(submit_move("e5"), *(submit_move(move) for move in FOOLS_MATE))
    with app_client(database, gated) as api:
        created = post_game(api)
        gated.wait_for_call()
        assert read_game(api, created["id"])["turn_in_progress"] is None

        gated.release()
        gated.wait_for_call()  # White's second model call: its Illegal move attempt is stored
        game = read_game(api, created["id"])

        assert game["turns"] == []
        [attempt] = game["turn_in_progress"]["tool_calls"]
        assert attempt.pop("result").startswith("Illegal move")
        assert game["turn_in_progress"] == {
            "ply": 1,
            "color": "white",
            "agent_id": game["white_agent"]["id"],
            "model_call_count": 1,
            "tool_calls": [
                {
                    "sequence": 1,
                    "model_call_sequence": 1,
                    "call_id": "call_1",
                    "name": "submit_move",
                    "arguments": '{"move": "e5"}',
                    "validity": "illegal_move",
                    "nul_replaced": False,
                    "illegal_move_kind": "piece_cannot_move_there",
                    "notation_mismatch": None,
                }
            ],
        }

        gated.release(len(FOOLS_MATE))
        game = wait_until_over(api, created["id"])
        assert game["turn_in_progress"] is None
        assert [turn["move_san"] for turn in game["turns"]] == FOOLS_MATE


def test_two_games_are_played_one_after_the_other(api: AppClient, fake: FakeModelClient) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE * 2))
    first, second = post_game(api), post_game(api, white=1, black=0)

    games = [wait_until_over(api, created["id"]) for created in (first, second)]

    assert [(g["status"], g["result"]) for g in games] == [("finished", "0-1")] * 2
    assert games[0]["started_at"] <= games[1]["started_at"]
    assert games[0]["finished_at"] <= games[1]["started_at"]  # never two at once
    assert fake.remaining == 0


# --- a whole Game -------------------------------------------------------------------------------


def test_two_fake_agents_play_a_scripted_game_to_checkmate(
    api: AppClient, fake: FakeModelClient
) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE))

    game = start_game(api)

    assert game["status"] == "finished"
    assert game["result"] == "0-1"
    assert game["termination"] == "checkmate"
    assert "1. f3 e5 2. g4 Qh4# 0-1" in game["pgn"]
    assert '[White "gpt-4.1-mini · native-bare-v1"]' in game["pgn"]
    assert [turn["move_san"] for turn in game["turns"]] == FOOLS_MATE
    assert [turn["color"] for turn in game["turns"]] == ["white", "black", "white", "black"]
    assert {turn["outcome"] for turn in game["turns"]} == {"move"}


def test_each_model_call_serves_the_models_reply_and_reasoning_text(
    api: AppClient, fake: FakeModelClient
) -> None:
    """The Model's words beside its raw response (#210); ``null`` where it returned none."""
    fake.add(
        submit_move("f3", content="A quiet start.", reasoning_content="Any move will do."),
        submit_move("e5", content="   "),
        *(submit_move(move) for move in FOOLS_MATE[2:]),
    )

    game = start_game(api)

    texts = [
        (call["reply_text"], call["reasoning_text"])
        for turn in game["turns"]
        for call in turn["model_calls"]
    ]
    assert texts == [
        ("A quiet start.", "Any move will do."),
        (None, None),
        (None, None),
        (None, None),
    ]


def test_the_model_is_offered_submit_move_from_the_mcp_server(
    api: AppClient, fake: FakeModelClient
) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE))

    start_game(api)

    request = fake.requests[0]
    assert [f.name for f in request.functions] == ["submit_move"]
    assert request.functions[0].parameters["required"] == ["move"]
    assert request.model == "gpt-4.1-mini"
    assert fake.requests[1].model == "Llama-3.3-70B-Instruct"
    assert request.temperature == 1.0
    assert request.max_output_tokens == 8000


# --- internal errors (#54) ----------------------------------------------------------------------


def test_an_unexpected_model_client_error_aborts_the_game_with_an_internal_error_event(
    api: AppClient, fake: FakeModelClient, caplog: pytest.LogCaptureFixture
) -> None:
    fake.add(submit_move("f3"), RuntimeError("boom"))

    game = start_game(api)

    assert game["status"] == "aborted"
    assert game["result"] is None
    assert game["finished_at"] is not None
    white, black = game["turns"]
    assert white["outcome"] == "move"
    assert black["outcome"] == "aborted"
    assert black["model_call_count"] == 0
    [event] = black["infrastructure_events"]
    assert event["kind"] == "internal_error"
    assert event["message"] == "RuntimeError: boom"
    assert "1. f3 *" in game["pgn"]
    [logged] = [r for r in caplog.records if r.exc_info and r.name.startswith("kingsturn")]
    assert logged.getMessage() == "Turn 2 (black) aborted by an internal error"


def test_the_full_text_of_a_long_internal_error_is_logged_though_the_trace_keeps_a_bound(
    api: AppClient, fake: FakeModelClient, caplog: pytest.LogCaptureFixture
) -> None:
    # The stored message is bounded and tested at play_turn; the log keeps everything (#59).
    fake.add(RuntimeError("x" * 5000))

    start_game(api)

    [logged] = [r for r in caplog.records if r.exc_info and r.name.startswith("kingsturn")]
    assert logged.exc_info is not None
    assert "RuntimeError: " + "x" * 5000 in logging.Formatter().formatException(logged.exc_info)


# --- reproducibility ---------------------------------------------------------------------------


def test_turn_messages_are_identical_for_agents_sharing_a_harness_version(
    api: AppClient, fake: FakeModelClient
) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE))
    fake.add(*(submit_move(move) for move in FOOLS_MATE))

    first = start_game(api, white=0, black=1)
    second = start_game(api, white=1, black=0)

    assert first["turns"][0]["agent_id"] != second["turns"][0]["agent_id"]
    for a, b in zip(first["turns"], second["turns"], strict=True):
        assert a["turn_message"].encode() == b["turn_message"].encode()
    assert fake.requests[0].messages == fake.requests[4].messages


# --- Notes (#23) --------------------------------------------------------------------------------


def add_test_experiment(
    api: AppClient,
    database: Database,
    harness_name: str,
    *,
    tools: Sequence[str] = ("submit_move",),
    protocol: str = "native",
) -> None:
    """An Experiment whose two Agents play under a copy of native-bare-v1 named ``harness_name``,
    with the given Tools and Tool-call protocol. Test setup only: no seeded Harness version uses
    the Memory layer or the ``text`` protocol yet.

    The Harness version is made through ``POST /api/harness-versions`` (#160), so the test does
    not depend on its table's columns. No endpoint makes an Experiment or Agents yet: those two
    rows are still written directly."""
    versions: list[dict[str, Any]] = api.get("/api/harness-versions").json()
    [bare] = [version for version in versions if version["name"] == "native-bare-v1"]
    response = api.post(
        "/api/harness-versions",
        json={
            **{field: bare[field] for field in HARNESS_DRAFT_FIELDS},
            "tools": list(tools),
            "tool_call_protocol": protocol,
            "name": harness_name,
            "based_on_id": bare["id"],
            "change_note": f"Test setup: {', '.join(tools)} under the {protocol} protocol.",
        },
    )
    assert response.status_code == 201, response.text
    harness_version_id = UUID(response.json()["id"])
    with Session(database.engine) as session, session.begin():
        agents = [
            AgentRow(
                id=uuid4(),
                name=f"{model} · {harness_name}",
                model=model,
                harness_version_id=harness_version_id,
            )
            for model in ("gpt-4.1-mini", "Llama-3.3-70B-Instruct")
        ]
        session.add(
            ExperimentRow(
                id=uuid4(), name=f"{harness_name} test", created_at=datetime.now(UTC), agents=agents
            )
        )


def test_a_note_is_shown_in_the_same_agents_next_turn_and_served_on_both_turns(
    api: AppClient, fake: FakeModelClient, database: Database
) -> None:
    add_test_experiment(
        api, database, "native-bare-memory-test", tools=("submit_move", "write_note")
    )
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
    api: AppClient, fake: FakeModelClient, database: Database
) -> None:
    add_test_experiment(api, database, "only-try-move", tools=("submit_move", "try_move"))
    fake.add(
        Reply(tool_calls=(tool_call("try_move", {"move": "f3"}, "call_try"),)),
        *(submit_move(move) for move in FOOLS_MATE),
    )

    game = start_game(api, harness="only-try-move")

    assert (game["status"], game["termination"]) == ("finished", "checkmate")
    assert [function.name for function in fake.requests[0].functions] == ["submit_move", "try_move"]
    assert game["turns"][0]["tool_calls"][0]["validity"] == "valid"


# --- the ``text`` Tool-call protocol (#24) ------------------------------------------------------


def text_block(name: str, arguments: str) -> Reply:
    """A reply holding one tool call block, unclosed as a Provider honouring the stop returns it."""
    return Reply(content=f'<tool_call>\n{{"name": "{name}", "arguments": {arguments}}}\n')


def test_a_game_plays_under_the_text_protocol_and_three_malformed_calls_forfeit_it(
    api: AppClient, fake: FakeModelClient, database: Database
) -> None:
    add_test_experiment(api, database, "text-bare-test", protocol="text")
    broken = Reply(content='<tool_call>\n{"name": "submit_move", "arguments": {"move": \n')
    fake.add(
        broken,
        text_block("submit_move", '{"move": "f3"}'),
        text_block("submit_move", '{"move": "e5"}'),
        text_block("submit_move", '{"move": "g4"}'),
        broken,
        text_block("get_board", "{}"),
        text_block("submit_move", '"Qh4#"'),
    )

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
    assert all(request.functions == () for request in fake.requests)
    assert all(request.stop == ("</tool_call>",) for request in fake.requests)


def test_under_the_text_protocol_the_reply_text_is_the_words_before_the_block(
    api: AppClient, fake: FakeModelClient, database: Database
) -> None:
    """The block is the tool call, served as one; only the words the Model wrote before it are its
    reply text (#210). A reply that is only a block has none."""
    add_test_experiment(api, database, "text-bare-words-test", protocol="text")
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


# --- API errors ---------------------------------------------------------------------------------


def test_reading_an_unknown_game_is_404(api: AppClient) -> None:
    response = api.get("/api/games/00000000-0000-4000-8000-00000000dead")

    assert response.status_code == 404


def test_starting_a_game_with_an_unknown_agent_is_404(api: AppClient) -> None:
    experiment = seeded(api)

    response = api.post(
        "/api/games",
        json={
            "experiment_id": experiment["id"],
            "white_agent_id": experiment["agents"][0]["id"],
            "black_agent_id": "00000000-0000-4000-8000-00000000dead",
        },
    )

    assert response.status_code == 404


def test_starting_a_game_without_a_model_client_is_503(database: Database) -> None:
    seed_slice_one(database)
    client = app_client(database)
    experiment = client.get("/api/experiments").json()[0]

    response = client.post(
        "/api/games",
        json={
            "experiment_id": experiment["id"],
            "white_agent_id": experiment["agents"][0]["id"],
            "black_agent_id": experiment["agents"][1]["id"],
        },
    )

    assert response.status_code == 503


# --- cost (#67): the serialization; the totals are tested at the port -------------------------


def test_costs_are_served_as_decimal_strings(api: AppClient, fake: FakeModelClient) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE))  # 100 in / 20 out tokens per call

    game = start_game(api)  # White: gpt-4.1-mini, Black: Llama-3.3-70B-Instruct

    assert game["cost_usd"] == "0.0003144000"
    assert [t["cost_usd"] for t in game["turns"]] == ["0.0000720000", "0.0000852000"] * 2
    assert game["turns"][0]["model_calls"][0]["cost_usd"] == "0.0000720000"
    assert game["price_table_versions"] == ["v2"]


def test_a_game_left_running_by_a_dead_process_is_aborted_when_the_app_starts(
    database: Database, fake: FakeModelClient
) -> None:
    """The sweep (#68): the orphan reads back as aborted, with its `orphaned` event."""
    seed_slice_one(database)
    configuration = SqlConfigurationRepository(database)
    experiment = configuration.list_experiments()[0]  # the oldest: the v1 Experiment
    white, black = (configuration.get_agent(a.id) for a in experiment.agents)
    assert white is not None
    assert black is not None
    # Queued, then claimed: the only way a Game starts (ADR-0019), as a worker that died mid-Game
    # would have left it.
    games = SqlGameRepository(database)
    game_id = queue_one(
        games,
        experiment_id=experiment.id,
        white=white,
        black=black,
        start_fen=chess.STARTING_FEN,
        queued_at=datetime.now(UTC),
    )
    claimed = games.claim_next_queued(claimed_at=datetime.now(UTC))
    assert claimed is not None
    assert claimed.game_id == game_id

    with app_client(database, fake) as client:
        game = wait_until_over(client, str(game_id))

    assert game["status"] == "aborted"
    assert game["result"] is None
    [turn] = game["turns"]
    assert turn["outcome"] == "aborted"
    assert [e["kind"] for e in turn["infrastructure_events"]] == ["orphaned"]
