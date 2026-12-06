"""Slice 1 through the HTTP API: two Agents play a Game with the fake Model (#18).

Each test starts a Game with ``POST /api/games`` (it is queued; the app's worker plays it, #66),
waits until the Game is over, and reads it back with ``GET /api/games/{id}``: result, PGN,
every Turn and its trace. The fake Model is scripted per model
call; Turns alternate White, Black, so one script serves both Agents.
"""

import asyncio
import json
import logging
import threading
import time
from collections.abc import Iterator
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

import chess
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from fakes import FakeModelClient, Reply, rate_limited, submit_move, tool_call, wire_request
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import (
    SqlConfigurationRepository,
    SqlGameRepository,
)
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.application.ports.model_client import (
    ModelRequest,
    ModelResponse,
    ProviderUnavailable,
)
from kingsturn.config import Settings
from kingsturn.main import AppDependencies, create_app

FOOLS_MATE = ["f3", "e5", "g4", "Qh4#"]


@pytest.fixture
def fake() -> FakeModelClient:
    return FakeModelClient()


@pytest.fixture
def api(database: Database, fake: FakeModelClient) -> Iterator[TestClient]:
    seed_slice_one(database)
    settings = Settings(game_poll_interval_seconds=0.01)
    app = create_app(settings, AppDependencies(database=database, model_client=fake))
    with TestClient(app) as client:
        yield client


def seeded(api: TestClient, harness: str = "native-bare-v1") -> dict[str, Any]:
    """The seeded Experiment whose Agents use the named Harness version."""
    [experiment] = [
        experiment
        for experiment in api.get("/api/experiments").json()
        if experiment["agents"][0]["harness_version"]["name"] == harness
    ]
    return experiment


def post_game(
    api: TestClient, white: int = 0, black: int = 1, harness: str = "native-bare-v1"
) -> dict[str, Any]:
    experiment = seeded(api, harness)
    agents = experiment["agents"]
    response = api.post(
        "/api/games",
        json={
            "experiment_id": experiment["id"],
            "white_agent_id": agents[white]["id"],
            "black_agent_id": agents[black]["id"],
        },
    )
    assert response.status_code == 201, response.text
    created: dict[str, Any] = response.json()
    return created


def read_game(api: TestClient, game_id: str) -> dict[str, Any]:
    game: dict[str, Any] = api.get(f"/api/games/{game_id}").json()
    return game


def wait_until_over(api: TestClient, game_id: str, timeout: float = 10.0) -> dict[str, Any]:
    """Read the Game once the worker has finished with it (a bound only; it normally takes ms)."""
    deadline = time.monotonic() + timeout
    while (game := read_game(api, game_id))["status"] in ("queued", "running"):
        assert time.monotonic() < deadline, f"Game still {game['status']} after {timeout}s"
        time.sleep(0.005)
    return game


def start_game(
    api: TestClient, white: int = 0, black: int = 1, harness: str = "native-bare-v1"
) -> dict[str, Any]:
    """Queue a Game and return it once the worker has played it."""
    return wait_until_over(api, post_game(api, white, black, harness)["id"])


# --- seeded configuration ----------------------------------------------------------------------


def test_the_seeded_experiment_has_two_agents_on_the_native_bare_harness(api: TestClient) -> None:
    experiment = seeded(api)

    assert [agent["model"] for agent in experiment["agents"]] == [
        "gpt-4.1-mini",
        "Llama-3.3-70B-Instruct",
    ]
    harness = experiment["agents"][0]["harness_version"]
    assert harness["name"] == "native-bare-v1"
    assert harness["tool_set"] == "bare"
    assert harness["tool_call_protocol"] == "native"
    assert harness["turn_budget"] == {
        "max_model_calls": 15,
        "max_output_tokens": 8000,
        "max_illegal_move_attempts": 3,
        "max_malformed_tool_calls": 3,
        "max_note_chars": 500,
    }


def test_native_bare_v2_allows_five_illegal_move_attempts_and_v1_is_unchanged(
    api: TestClient,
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


def test_seeding_twice_changes_nothing(api: TestClient, database: Database) -> None:
    seed_slice_one(database)

    assert len(api.get("/api/experiments").json()) == 2


# --- queued, running, finished (#66) ------------------------------------------------------------


class GatedModelClient:
    """Answers like ``inner``, but only when the test lets it: one ``release()`` per model call.

    Each call announces itself on ``arrived`` before it waits, so the test can block on that instead
    of sleeping. The wait happens in a thread so the app's event loop (which also serves the test's
    HTTP requests) is never blocked.
    """

    def __init__(self, inner: FakeModelClient) -> None:
        self._inner = inner
        self._permits = threading.Semaphore(0)
        self.arrived = threading.Semaphore(0)

    def release(self, calls: int = 1) -> None:
        for _ in range(calls):
            self._permits.release()

    def wait_for_call(self) -> None:
        assert self.arrived.acquire(timeout=10), "the worker never made a model call"

    async def complete(self, request: ModelRequest) -> ModelResponse:
        self.arrived.release()
        assert await asyncio.to_thread(self._permits.acquire, True, 10), "never released"
        return await self._inner.complete(request)


def test_a_game_is_queued_then_runs_then_finishes_and_its_turns_are_readable_meanwhile(
    database: Database, fake: FakeModelClient
) -> None:
    seed_slice_one(database)
    gated = GatedModelClient(fake)
    fake.add(*(submit_move(move) for move in FOOLS_MATE))
    app = create_app(
        Settings(game_poll_interval_seconds=0.01),
        AppDependencies(database=database, model_client=gated),
    )
    with TestClient(app) as api:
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


def test_two_games_are_played_one_after_the_other(api: TestClient, fake: FakeModelClient) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE * 2))
    first, second = post_game(api), post_game(api, white=1, black=0)

    games = [wait_until_over(api, created["id"]) for created in (first, second)]

    assert [(g["status"], g["result"]) for g in games] == [("finished", "0-1")] * 2
    assert games[0]["started_at"] <= games[1]["started_at"]
    assert games[0]["finished_at"] <= games[1]["started_at"]  # never two at once
    assert fake.remaining == 0


# --- a whole Game -------------------------------------------------------------------------------


def test_two_fake_agents_play_a_scripted_game_to_checkmate(
    api: TestClient, fake: FakeModelClient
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


def test_every_turn_has_its_message_and_trace(api: TestClient, fake: FakeModelClient) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE))

    game = start_game(api)

    second = game["turns"][1]
    assert second["turn_message"] == (
        "Position (FEN): rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR b KQkq - 0 1\n"
        "You play Black. It is move 1.\n"
        "Your opponent's last move: f3.\n"
        "Submit your move with the submit_move tool."
    )
    assert second["model_call_count"] == 1
    assert (second["illegal_move_attempts"], second["malformed_tool_calls"]) == (0, 0)
    assert (second["input_tokens"], second["output_tokens"]) == (100, 20)
    [call] = second["tool_calls"]
    assert call == {
        "sequence": 1,
        "model_call_sequence": 1,
        "call_id": "call_1",
        "name": "submit_move",
        "arguments": '{"move": "e5"}',
        "result": "Move accepted: e5.",
        "validity": "valid",
        "nul_replaced": False,
        "illegal_move_kind": None,
        "notation_mismatch": False,
    }


def test_the_model_is_offered_submit_move_from_the_mcp_server(
    api: TestClient, fake: FakeModelClient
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


def test_raw_requests_and_responses_are_stored_byte_for_byte(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(Reply(content="Let me think… ♞"), *(submit_move(move) for move in FOOLS_MATE))

    game = start_game(api)

    stored = [call for turn in game["turns"] for call in turn["model_calls"]]
    assert len(stored) == len(fake.requests) == 5
    # The fake builds raw text from the request it was given; compare with what was stored.
    assert [call["raw_request"] for call in stored] == [wire_request(r) for r in fake.requests]
    assert json.loads(stored[0]["raw_response"])["content"] == "Let me think… ♞"
    assert [call["sequence"] for call in game["turns"][0]["model_calls"]] == [1, 2]


def test_a_text_reply_without_a_tool_call_gets_the_reminder(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(Reply(content="I like f3."), *(submit_move(move) for move in FOOLS_MATE))

    game = start_game(api)

    assert game["turns"][0]["model_call_count"] == 2
    second_call = fake.requests[1]
    assert second_call.messages[-1].content == (
        "You did not call a tool. Submit your move by calling the submit_move tool."
    )


def test_an_empty_truncated_reply_is_not_sent_back_and_the_turn_plays_on(
    api: TestClient, fake: FakeModelClient
) -> None:
    # A reasoning Model spends its whole output budget thinking: no content, no tool call (#55).
    truncated = Reply(content=None, reasoning_content="Let me think…", output_tokens=8000)
    fake.add(truncated, *(submit_move(move) for move in FOOLS_MATE))

    game = start_game(api)

    assert game["result"] == "0-1"
    first = game["turns"][0]
    assert first["model_call_count"] == 2
    assert first["outcome"] == "move"
    retry = fake.requests[1]
    assert [type(m).__name__ for m in retry.messages] == [
        "SystemMessage",
        "UserMessage",
        "UserMessage",
    ]
    assert retry.messages[-1].content == (
        "You did not call a tool. Submit your move by calling the submit_move tool."
    )


def test_a_reply_with_only_text_is_still_sent_back(api: TestClient, fake: FakeModelClient) -> None:
    fake.add(Reply(content="I like f3."), *(submit_move(move) for move in FOOLS_MATE))

    start_game(api)

    assert [type(m).__name__ for m in fake.requests[1].messages] == [
        "SystemMessage",
        "UserMessage",
        "AssistantMessage",
        "UserMessage",
    ]


# --- Turn budget and Forfeits -------------------------------------------------------------------


def test_an_illegal_move_is_explained_and_the_turn_continues(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(submit_move("e5"), *(submit_move(move) for move in FOOLS_MATE))

    game = start_game(api)

    first = game["turns"][0]
    assert first["outcome"] == "move"
    assert first["illegal_move_attempts"] == 1
    assert [c["validity"] for c in first["tool_calls"]] == ["illegal_move", "valid"]
    assert first["tool_calls"][0]["result"] == (
        "Illegal move: e5 is not a legal move in this position."
    )
    assert fake.requests[1].messages[-1].content == first["tool_calls"][0]["result"]


def test_every_rejected_move_shows_its_illegal_move_kind_and_an_accepted_move_shows_none(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(
        submit_move("hello"),
        submit_move("a3a4"),
        submit_move("e5"),
        submit_move("Ra3"),
        submit_move("f3"),
        submit_move("e5"),
        submit_move("f3"),  # white's own move from its first turn
        submit_move("g4"),
        submit_move("Qh4#"),
    )

    game = start_game(api, harness="native-bare-v2")

    kinds = [[c["illegal_move_kind"] for c in turn["tool_calls"]] for turn in game["turns"]]
    assert kinds == [
        ["unreadable", "no_own_piece", "piece_cannot_move_there", "path_blocked", None],
        [None],
        ["already_played", None],
        [None],
    ]


def test_a_wrong_capture_sign_is_accepted_and_shown_as_a_notation_mismatch(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(submit_move("f3"), submit_move("e5"), submit_move("g4"), submit_move("Qxh4#"))

    game = start_game(api)

    assert game["result"] == "0-1"
    last = game["turns"][3]
    assert last["move_san"] == "Qh4#"
    assert [c["notation_mismatch"] for c in last["tool_calls"]] == [True]
    assert [c["notation_mismatch"] for c in game["turns"][2]["tool_calls"]] == [False]


def test_three_illegal_move_attempts_forfeit_and_lose_the_game(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(submit_move("e5"), submit_move("Ke2"), submit_move("castle"))

    game = start_game(api)

    assert game["status"] == "finished"
    assert game["result"] == "0-1"
    assert game["termination"] == "forfeit"
    assert game["forfeit_reason"] == "illegal_move_limit"
    [turn] = game["turns"]
    assert turn["outcome"] == "forfeit"
    assert turn["forfeit_reason"] == "illegal_move_limit"
    assert turn["illegal_move_attempts"] == 3
    assert turn["move_uci"] is None
    assert '[Result "0-1"]' in game["pgn"]


def test_under_native_bare_v2_a_fourth_illegal_move_attempt_does_not_forfeit(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(
        submit_move("e5"),
        submit_move("Ke2"),
        submit_move("castle"),
        submit_move("Kd2"),
        *(submit_move(move) for move in FOOLS_MATE),
    )

    game = start_game(api, harness="native-bare-v2")

    first = game["turns"][0]
    assert first["outcome"] == "move"
    assert first["illegal_move_attempts"] == 4
    assert game["termination"] == "checkmate"


def test_under_native_bare_v2_five_illegal_move_attempts_forfeit_and_lose_the_game(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(
        submit_move("e5"),
        submit_move("Ke2"),
        submit_move("castle"),
        submit_move("Kd2"),
        submit_move("Qd4"),
    )

    game = start_game(api, harness="native-bare-v2")

    assert game["result"] == "0-1"
    assert game["forfeit_reason"] == "illegal_move_limit"
    [turn] = game["turns"]
    assert turn["outcome"] == "forfeit"
    assert turn["forfeit_reason"] == "illegal_move_limit"
    assert turn["illegal_move_attempts"] == 5
    assert turn["move_uci"] is None


def test_exceeding_the_model_call_limit_forfeits(api: TestClient, fake: FakeModelClient) -> None:
    fake.add(*(Reply(content="Hmm.") for _ in range(15)))

    game = start_game(api)

    [turn] = game["turns"]
    assert turn["outcome"] == "forfeit"
    assert turn["forfeit_reason"] == "model_call_limit"
    assert turn["model_call_count"] == 15
    assert game["result"] == "0-1"
    assert fake.remaining == 0


def test_malformed_tool_calls_are_counted_and_three_forfeit(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(
        Reply(tool_calls=(tool_call("get_board", {}),)),
        Reply(tool_calls=(tool_call("submit_move", "e4 please"),)),
        Reply(tool_calls=(tool_call("submit_move", {"square": "e4"}),)),
    )

    game = start_game(api)

    [turn] = game["turns"]
    assert turn["forfeit_reason"] == "malformed_tool_call_limit"
    assert turn["malformed_tool_calls"] == 3
    results = [c["result"] for c in turn["tool_calls"]]
    assert results[0] == (
        "Malformed tool call: there is no tool named get_board. Available tools: submit_move."
    )
    assert results[1] == "Malformed tool call: the arguments are not a JSON object."
    assert results[2].startswith("Malformed tool call: ")
    assert {c["validity"] for c in turn["tool_calls"]} == {"malformed"}


def test_calls_after_the_accepted_move_are_recorded_as_skipped(
    api: TestClient, fake: FakeModelClient
) -> None:
    both = Reply(
        tool_calls=(
            tool_call("submit_move", {"move": "f3"}, "call_a"),
            tool_call("submit_move", {"move": "e4"}, "call_b"),
        )
    )
    fake.add(both, *(submit_move(move) for move in FOOLS_MATE[1:]))

    game = start_game(api)

    first = game["turns"][0]
    assert first["move_san"] == "f3"
    assert [c["validity"] for c in first["tool_calls"]] == ["valid", "skipped"]


# --- infrastructure ----------------------------------------------------------------------------


def test_a_retried_rate_limit_is_not_charged_and_is_stored_as_an_event(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(submit_move("f3", transient_failures=(rate_limited(7),)))
    fake.add(*(submit_move(move) for move in FOOLS_MATE[1:]))

    game = start_game(api)

    first = game["turns"][0]
    assert first["model_call_count"] == 1
    assert first["outcome"] == "move"
    assert first["model_calls"][0]["retries"] == 1
    [event] = first["infrastructure_events"]
    assert event["kind"] == "transient_failure"
    assert event["status_code"] == 429
    assert event["retry_after_seconds"] == 7
    assert event["model_call_sequence"] == 1
    assert game["result"] == "0-1"


def test_a_provider_that_stays_unavailable_aborts_the_game_without_a_result(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(ProviderUnavailable("HTTP 503", status_code=503, raw_request="{}"))

    game = start_game(api)

    assert game["status"] == "aborted"
    assert game["result"] is None
    [turn] = game["turns"]
    assert turn["outcome"] == "aborted"
    assert turn["model_call_count"] == 0
    [event] = turn["infrastructure_events"]
    assert (event["kind"], event["status_code"]) == ("provider_unavailable", 503)


# --- NUL characters (#56) -----------------------------------------------------------------------


def test_a_nul_character_in_a_tool_call_is_stored_visibly_and_flagged(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(submit_move("e4\x00"), *(submit_move(move) for move in FOOLS_MATE))

    game = start_game(api)

    assert game["result"] == "0-1"
    illegal, valid = game["turns"][0]["tool_calls"]
    # The arguments are JSON text, so the NUL arrives already escaped and is kept as it came.
    assert illegal["arguments"] == '{"move": "e4\\u0000"}'
    assert "\u2400" in illegal["result"]
    assert "\x00" not in illegal["result"]
    assert illegal["nul_replaced"] is True
    assert valid["nul_replaced"] is False
    # What was sent stays byte-for-byte: JSON escapes the NUL, so nothing had to be replaced.
    stored = [call for turn in game["turns"] for call in turn["model_calls"]]
    assert [call["raw_request"] for call in stored] == [wire_request(r) for r in fake.requests]
    assert "\\u0000" in stored[1]["raw_request"]
    assert {call["nul_replaced"] for call in stored} == {False}


def test_a_nul_character_in_a_provider_body_is_stored_visibly_and_flagged(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(
        ProviderUnavailable(
            "HTTP 502: bad gateway\x00", status_code=502, raw_request="{}", raw_response="<\x00>"
        )
    )

    game = start_game(api)

    [event] = game["turns"][0]["infrastructure_events"]
    assert event["message"] == "HTTP 502: bad gateway\u2400"
    assert event["raw_response"] == "<\u2400>"
    assert event["nul_replaced"] is True


# --- internal errors (#54) ----------------------------------------------------------------------


def test_an_unexpected_model_client_error_aborts_the_game_with_an_internal_error_event(
    api: TestClient, fake: FakeModelClient, caplog: pytest.LogCaptureFixture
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


def test_a_long_internal_error_message_is_stored_bounded(
    api: TestClient, fake: FakeModelClient, caplog: pytest.LogCaptureFixture
) -> None:
    fake.add(RuntimeError("x" * 5000))

    game = start_game(api)

    [event] = game["turns"][0]["infrastructure_events"]
    assert event["message"] == (
        "RuntimeError: " + "x" * 500 + " … [truncated: 5000 characters in all]"
    )
    # The log keeps everything.
    [logged] = [r for r in caplog.records if r.exc_info and r.name.startswith("kingsturn")]
    assert logged.exc_info is not None
    assert "RuntimeError: " + "x" * 5000 in logging.Formatter().formatException(logged.exc_info)


def test_an_internal_error_message_with_a_nul_is_stored(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(RuntimeError("bad" + chr(0) + "byte"))

    game = start_game(api)

    [event] = game["turns"][0]["infrastructure_events"]
    assert event["message"] == "RuntimeError: bad" + chr(0x2400) + "byte"
    assert event["nul_replaced"] is True


def test_an_internal_error_mid_turn_keeps_the_trace_so_far(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(Reply(content="Let me think."), RuntimeError("boom"))

    game = start_game(api)

    [turn] = game["turns"]
    assert turn["outcome"] == "aborted"
    assert turn["model_call_count"] == 1
    assert json.loads(turn["model_calls"][0]["raw_response"])["content"] == "Let me think."
    assert [e["kind"] for e in turn["infrastructure_events"]] == ["internal_error"]


def test_a_turn_message_template_that_cannot_be_rendered_aborts_the_game(
    api: TestClient, fake: FakeModelClient, database: Database
) -> None:
    with database.engine.begin() as connection:
        connection.execute(
            text("UPDATE harness_versions SET turn_message_template = 'Play {nonsense}.'")
        )

    game = start_game(api)

    assert game["status"] == "aborted"
    [turn] = game["turns"]
    assert turn["outcome"] == "aborted"
    assert turn["turn_message"] == ""
    [event] = turn["infrastructure_events"]
    assert event["kind"] == "internal_error"
    assert event["message"] == "KeyError: 'nonsense'"
    assert fake.requests == []


# --- reproducibility ---------------------------------------------------------------------------


def test_turn_messages_are_identical_for_agents_sharing_a_harness_version(
    api: TestClient, fake: FakeModelClient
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


def test_reading_an_unknown_game_is_404(api: TestClient) -> None:
    response = api.get("/api/games/00000000-0000-4000-8000-00000000dead")

    assert response.status_code == 404


def test_starting_a_game_with_an_unknown_agent_is_404(api: TestClient) -> None:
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
    client = TestClient(create_app(Settings(), AppDependencies(database=database)))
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


# --- cost (#67) ---------------------------------------------------------------------------------


def test_every_model_call_turn_and_the_game_have_a_cost_that_adds_up(
    api: TestClient, fake: FakeModelClient
) -> None:
    fake.add(*(submit_move(move) for move in FOOLS_MATE))  # 100 in / 20 out tokens per call

    game = start_game(api)  # White: gpt-4.1-mini, Black: Llama-3.3-70B-Instruct

    white_call_cost = Decimal("0.000072")  # 100 * 0.40/1M + 20 * 1.60/1M
    black_call_cost = Decimal("0.0000852")  # 120 * 0.71/1M
    turns = game["turns"]
    expected = [white_call_cost, black_call_cost, white_call_cost, black_call_cost]
    assert [Decimal(c["cost_usd"]) for t in turns for c in t["model_calls"]] == expected
    assert {c["price_table_version"] for t in turns for c in t["model_calls"]} == {"v1"}
    assert [Decimal(t["cost_usd"]) for t in turns] == expected
    assert Decimal(game["cost_usd"]) == sum(expected)
    assert game["price_table_versions"] == ["v1"]


def test_a_turn_with_several_model_calls_sums_them(api: TestClient, fake: FakeModelClient) -> None:
    fake.add(Reply(content="thinking"), *(submit_move(move) for move in FOOLS_MATE))

    game = start_game(api)

    first = game["turns"][0]
    assert len(first["model_calls"]) == 2
    assert Decimal(first["cost_usd"]) == sum(Decimal(c["cost_usd"]) for c in first["model_calls"])


def test_a_model_missing_from_the_price_table_costs_null_and_does_not_fail_the_turn(
    api: TestClient, fake: FakeModelClient, database: Database
) -> None:
    with database.engine.begin() as connection:
        connection.execute(
            text("UPDATE agents SET model = 'unpriced-model' WHERE model LIKE 'Llama%'")
        )
    fake.add(*(submit_move(move) for move in FOOLS_MATE))

    game = start_game(api)

    white, black, *_ = game["turns"]
    assert game["status"] == "finished"
    assert white["cost_usd"] is not None
    assert black["model_calls"][0]["cost_usd"] is None
    assert black["model_calls"][0]["price_table_version"] is None
    assert black["cost_usd"] is None
    assert game["cost_usd"] is None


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
    game_id = SqlGameRepository(database).create_game(
        experiment_id=experiment.id,
        white=white,
        black=black,
        start_fen=chess.STARTING_FEN,
        started_at=datetime.now(UTC),
    )
    app = create_app(
        Settings(game_poll_interval_seconds=0.01),
        AppDependencies(database=database, model_client=fake),
    )

    with TestClient(app) as client:
        game = wait_until_over(client, str(game_id))

    assert game["status"] == "aborted"
    assert game["result"] is None
    [turn] = game["turns"]
    assert turn["outcome"] == "aborted"
    assert [e["kind"] for e in turn["infrastructure_events"]] == ["orphaned"]
