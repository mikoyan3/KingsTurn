"""Slice 1 through the HTTP API: two Agents play a Game with the fake Model (#18).

These are smoke tests of the HTTP adapter: the served JSON of a Game (pinned byte for byte by the
golden test, #105), its cost as a decimal string, the lifecycle a client sees, and the error
statuses. The trace itself (every Turn, model call, tool call and event field, the NUL replacement,
the totals and the unknown-cost rule) is tested at the Game repository port, in
``test_game_repository_contract.py`` and ``test_game_read_model_postgres.py`` (#105). The Turn rules
(Illegal move attempts and Forfeits, Malformed tool calls, skipped calls, reminders) are tested at
the ``play_turn`` seam in ``test_turn_rules.py``, transient failures and aborts in
``test_turn_infrastructure_events.py``. Games under Harness versions with other Tools or the
``text`` protocol are in ``test_games_with_harness_settings_api.py``.

Each test starts a Game with ``POST /api/games`` (it is queued; the app's worker plays it, #66),
waits until the Game is over, and reads it back with ``GET /api/games/{id}``. The fake Model is
scripted per model call; Turns alternate White, Black, so one script serves both Agents.
"""

import json
import logging
import threading
from collections.abc import Iterator
from pathlib import Path

import anyio
import pytest
from sqlalchemy import text

from app_client import (
    UNKNOWN_ID,
    AppClient,
    app_client,
    fast_settings,
    game_between,
    moment,
    post_game,
    queue_game_in_database,
    read_game,
    seeded,
    start_game,
    wait_until_over,
)
from clocks import now
from fakes import FakeModelClient, GatedModelClient, Reply, submit_move, tool_call
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import SqlGameRepository
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.application.ports.model_client import (
    ModelRequest,
    ModelResponse,
    TransientFailure,
)
from known_games import FOOLS_MATE
from worker_polls import POLL_TIMEOUT_SECONDS

SEED = 7
"""Every Game these tests queue gets this sampling seed, so the served JSON is reproducible."""
GOLDEN_GAME = Path(__file__).parent / "fixtures" / "golden" / "game_every_field_family.json"


@pytest.fixture
def fake() -> FakeModelClient:
    return FakeModelClient()


def api_client(
    database: Database, fake: FakeModelClient, *, spending_caps: bool = True
) -> AppClient:
    """The seeded app, playing with ``fake`` and giving every Game the sampling seed ``SEED``."""
    seed_slice_one(database)
    return app_client(database, fake, seed_source=lambda: SEED, spending_caps=spending_caps)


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


def test_native_bare_v1_offers_only_submit_move_natively_under_the_standard_turn_budget(
    api: AppClient,
) -> None:
    harness = seeded(api)["agents"][0]["harness_version"]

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
    before = api.get("/api/experiments").json()

    seed_slice_one(database)

    assert len(before) == 2
    assert api.get("/api/experiments").json() == before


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
    assert moment(games[0]["started_at"]) <= moment(games[1]["started_at"])
    assert moment(games[0]["finished_at"]) <= moment(games[1]["started_at"])  # never two at once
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


def test_a_turn_with_overlong_names_from_the_provider_is_stored_whole(
    api: AppClient, fake: FakeModelClient
) -> None:
    unknown_tool, call_id, finish_reason = "tool" * 100, "call" * 100, "reason" * 10
    fake.add(
        Reply(tool_calls=(tool_call(unknown_tool, {}, call_id),), finish_reason=finish_reason),
        *(submit_move(move) for move in FOOLS_MATE),
    )

    game = wait_until_over(api, post_game(api)["id"])

    first = game["turns"][0]
    refused = first["tool_calls"][0]
    assert (refused["name"], refused["call_id"]) == (unknown_tool, call_id)
    assert refused["validity"] == "malformed"
    assert first["model_calls"][0]["finish_reason"] == finish_reason
    assert game["result"] == "0-1"


def test_the_model_is_offered_submit_move_from_the_mcp_server(
    api: AppClient, fake: FakeModelClient
) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE))

    start_game(api)

    request = fake.requests[0]
    assert [f.name for f in request.functions] == ["submit_move"]
    assert request.functions[0].parameters["required"] == ["move"]


def test_each_model_call_asks_the_agents_model_with_the_harness_settings(
    api: AppClient, fake: FakeModelClient
) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE))

    start_game(api)

    request = fake.requests[0]
    assert request.model == "gpt-4.1-mini"
    assert fake.requests[1].model == "Llama-3.3-70B-Instruct"
    assert request.temperature == 1.0
    assert request.max_output_tokens == 8000


# --- internal errors (#54) ----------------------------------------------------------------------


def test_an_unexpected_model_client_error_aborts_the_game_with_an_internal_error_event(
    api: AppClient, fake: FakeModelClient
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


def test_an_internal_error_is_logged_with_its_traceback_and_turn(
    api: AppClient, fake: FakeModelClient, caplog: pytest.LogCaptureFixture
) -> None:
    fake.add(submit_move("f3"), RuntimeError("boom"))

    start_game(api)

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


# --- API errors ---------------------------------------------------------------------------------


def test_reading_an_unknown_game_is_404(api: AppClient) -> None:
    response = api.get(f"/api/games/{UNKNOWN_ID}")

    assert (response.status_code, response.json()["code"]) == (404, "no_such_game")


def test_starting_a_game_with_an_unknown_agent_is_404(api: AppClient) -> None:
    experiment = seeded(api)

    response = api.post(
        "/api/games",
        json=game_between(experiment["agents"][0]["id"], UNKNOWN_ID, experiment["id"]),
    )

    assert (response.status_code, response.json()["code"]) == (404, "no_such_agent")


def test_starting_a_game_without_a_model_client_is_503(database: Database) -> None:
    seed_slice_one(database)
    client = app_client(database)
    experiment = client.get("/api/experiments").json()[0]

    white, black = (agent["id"] for agent in experiment["agents"])
    response = client.post("/api/games", json=game_between(white, black, experiment["id"]))

    assert (response.status_code, response.json()["code"]) == (503, "no_model_client")


# --- cost (#67): the serialization; the totals are tested at the port -------------------------


def test_costs_are_served_as_decimal_strings(api: AppClient, fake: FakeModelClient) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE))  # 100 in / 20 out tokens per call

    game = start_game(api)  # White: gpt-4.1-mini, Black: Llama-3.3-70B-Instruct

    assert game["cost_usd"] == "0.0003144000"
    assert [t["cost_usd"] for t in game["turns"]] == ["0.0000720000", "0.0000852000"] * 2
    assert game["turns"][0]["model_calls"][0]["cost_usd"] == "0.0000720000"
    assert game["price_table_versions"] == ["v2"]


class SilentAfterTheScript:
    """Answers like ``inner`` until its script is used up; the call after that never returns."""

    def __init__(self, inner: FakeModelClient) -> None:
        self._inner = inner
        self.is_waiting = threading.Event()

    async def complete(self, request: ModelRequest) -> ModelResponse:
        if self._inner.remaining == 0:
            self.is_waiting.set()
            await anyio.sleep_forever()
        return await self._inner.complete(request)


def test_an_app_that_closes_leaves_the_game_in_play_running_with_its_turns(
    database: Database, fake: FakeModelClient
) -> None:
    seed_slice_one(database)
    model = SilentAfterTheScript(fake)
    fake.add(submit_move("f3"))
    with app_client(database, model) as api:
        game_id = post_game(api)["id"]
        assert model.is_waiting.wait(POLL_TIMEOUT_SECONDS)  # for Black's move: White's is stored

    with app_client(database, settings=fast_settings(game_worker_enabled=False)) as api:
        game = read_game(api, game_id)

    assert game["status"] == "running"
    assert [turn["move_san"] for turn in game["turns"]] == ["f3"]


def test_a_game_left_running_by_a_dead_process_is_aborted_when_the_app_starts(
    database: Database, fake: FakeModelClient
) -> None:
    """The sweep (#68): the orphan reads back as aborted, with its `orphaned` event."""
    # Queued, then claimed: the only way a Game starts (ADR-0019), as a worker that died mid-Game
    # would have left it.
    game_id = queue_game_in_database(database)
    claimed = SqlGameRepository(database).claim_next_queued(claimed_at=now())
    assert claimed is not None
    assert claimed.game_id == game_id

    with app_client(database, fake) as client:
        game = wait_until_over(client, str(game_id))

    assert game["status"] == "aborted"
    assert game["result"] is None
    [turn] = game["turns"]
    assert turn["outcome"] == "aborted"
    assert [e["kind"] for e in turn["infrastructure_events"]] == ["orphaned"]
