"""The Export bundle of an Experiment (#34), as the analysis reads it: one zip, six files.

The bundle of the three Games of ``played_experiment.py``. Expected values are worked by hand from
the fake's fixed replies (100 input and 20 output tokens, 5 ms per model call), the Price table and
the Referee's scripted lines. The columns are the ones ``docs/thesis/experiments.md`` documents.
"""

import csv
import io
import json
import zipfile
from collections.abc import Iterator
from datetime import datetime, timedelta
from typing import Any

import chess.pgn
import pytest

from app_client import UNKNOWN_ID, AppClient, app_client, queue_game_in_database
from fakes import FakeModelClient, submit_move
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import EXPERIMENT_ID, seed_slice_one
from known_games import FOOLS_MATE, FOOLS_MATE_UCI
from played_experiment import (
    GPT,
    LLAMA,
    agent_ids,
    play_three_games,
    play_unevaluated,
    three_games_client,
)

MOVE_COLUMNS = [
    "game_id",
    "game_status",
    "ply",
    "move_number",
    "color",
    "agent_id",
    "agent",
    "model",
    "harness_version",
    "fen_before",
    "game_phase",
    "move_uci",
    "move_san",
    "best_move_uci",
    "best_centipawns",
    "best_mate",
    "second_move_uci",
    "second_centipawns",
    "second_mate",
    "after_centipawns",
    "after_mate",
    "move_class",
    "winning_chances_before",
    "winning_chances_after",
    "loss",
    "centipawn_loss",
    "accuracy",
]
TURN_COLUMNS = [
    "game_id",
    "game_status",
    "ply",
    "move_number",
    "color",
    "agent_id",
    "agent",
    "model",
    "harness_version",
    "fen_before",
    "turn_message",
    "outcome",
    "move_uci",
    "move_san",
    "forfeit_reason",
    "model_calls",
    "tool_calls",
    "illegal_move_attempts",
    "malformed_tool_calls",
    "input_tokens",
    "output_tokens",
    "reasoning_tokens",
    "latency_ms",
    "cost_usd",
    "note_received",
    "note_written",
    "note_truncated",
    "infrastructure_events",
]
TOOL_CALL_COLUMNS = [
    "game_id",
    "game_status",
    "ply",
    "move_number",
    "color",
    "agent_id",
    "agent",
    "model",
    "harness_version",
    "sequence",
    "model_call_sequence",
    "call_id",
    "name",
    "arguments",
    "result",
    "validity",
    "illegal_move_kind",
    "notation_mismatch",
    "nul_replaced",
]
MODEL_CALL_FIELDS = [
    "game_id",
    "game_status",
    "ply",
    "move_number",
    "color",
    "agent_id",
    "agent",
    "model",
    "harness_version",
    "sequence",
    "input_tokens",
    "output_tokens",
    "reasoning_tokens",
    "latency_ms",
    "retries",
    "finish_reason",
    "cost_usd",
    "price_table_version",
    "nul_replaced",
    "raw_request",
    "raw_response",
]


@pytest.fixture
def api(database: Database) -> Iterator[AppClient]:
    with three_games_client(database) as client:
        yield client


def download(api: AppClient) -> dict[str, str]:
    """The seeded Experiment's bundle: the text of each file by its name."""
    response = api.get(f"/api/experiments/{EXPERIMENT_ID}/export")
    assert response.status_code == 200, response.text
    with zipfile.ZipFile(io.BytesIO(response.content)) as bundle:
        return {name: bundle.read(name).decode("utf-8") for name in bundle.namelist()}


def csv_rows(text: str) -> tuple[list[str], list[dict[str, str]]]:
    """The columns and rows of a CSV file."""
    reader = csv.DictReader(io.StringIO(text, newline=""))
    rows = list(reader)
    return list(reader.fieldnames or []), rows


def pgn_games(text: str) -> list[chess.pgn.Game]:
    stream = io.StringIO(text)
    games = []
    while (game := chess.pgn.read_game(stream)) is not None:
        games.append(game)
    return games


def is_utc_iso_8601(value: str) -> bool:
    return datetime.fromisoformat(value).utcoffset() == timedelta(0)


def test_the_bundle_is_downloaded_as_a_zip_file(api: AppClient) -> None:
    play_three_games(api)

    response = api.get(f"/api/experiments/{EXPERIMENT_ID}/export")

    assert response.headers["content-type"] == "application/zip"
    assert response.headers["content-disposition"].startswith('attachment; filename="experiment-')
    assert response.headers["content-disposition"].endswith('.zip"')
    assert int(response.headers["content-length"]) == len(response.content)


def test_the_bundle_holds_the_six_documented_files(api: AppClient) -> None:
    play_three_games(api)

    assert sorted(download(api)) == [
        "experiment.json",
        "games.pgn",
        "model_calls.jsonl",
        "moves.csv",
        "tool_calls.csv",
        "turns.csv",
    ]


def test_experiment_json_holds_the_whole_configuration(api: AppClient) -> None:
    play_three_games(api)
    served = api.get(f"/api/experiments/{EXPERIMENT_ID}").json()
    [harness_id] = {agent["harness_version"]["id"] for agent in served["agents"]}

    experiment = json.loads(download(api)["experiment.json"])

    assert experiment["format"] == "kingsturn.experiment/3"
    assert experiment["id"] == str(EXPERIMENT_ID)
    assert experiment["name"] == served["name"]
    assert experiment["spending_cap_usd"] == "10.00"
    assert [(a["id"], a["model"], a["harness_version_id"]) for a in experiment["agents"]] == [
        (a["id"], a["model"], harness_id) for a in served["agents"]
    ]
    # The whole version, with its lineage, exactly as the API serves it.
    assert experiment["harness_versions"] == [api.get(f"/api/harness-versions/{harness_id}").json()]
    assert experiment["opening_suite"]["version"] == "v1"
    assert experiment["opening_suite"]["positions"][1] == {
        "name": "Italian Game, Giuoco Piano",
        "moves_san": ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"],
        "fen": "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
    }
    assert experiment["evaluation_setups"] == [
        {
            "engine": "FakeFish 1",
            "referee_settings": {"nodes": 1_000_000, "hash_mb": 64, "threads": 1, "multipv": 2},
            "metric_definitions_version": "v1",
        }
    ]
    [price_table] = experiment["price_tables"]
    assert (price_table["version"], price_table["verified"]) == ("v2", True)
    assert price_table["usd_per_million_tokens"][GPT] == {
        "input": "0.40",
        "output": "1.60",
        "reasoning": None,
    }


def test_experiment_json_lists_every_game_with_its_agents_start_and_ending(
    api: AppClient,
) -> None:
    game_ids = play_three_games(api)

    experiment = json.loads(download(api)["experiment.json"])

    games = experiment["games"]
    assert [game["id"] for game in games] == game_ids
    assert [(g["status"], g["result"], g["termination"], g["forfeit_reason"]) for g in games] == [
        ("finished", "0-1", "checkmate", None),
        ("finished", "0-1", "checkmate", None),
        ("finished", "1-0", "forfeit", "illegal_move_limit"),
    ]
    ids = agent_ids(api)
    assert (games[0]["white_agent_id"], games[0]["black_agent_id"]) == (ids[GPT], ids[LLAMA])
    assert games[0]["start_fen"] == chess.STARTING_FEN
    assert games[0]["seed"] == api.get(f"/api/games/{game_ids[0]}").json()["seed"]


def test_experiment_json_gives_every_time_in_utc_iso_8601(api: AppClient) -> None:
    game_ids = play_three_games(api)

    experiment = json.loads(download(api)["experiment.json"])

    games = experiment["games"]
    assert len(games) == len(game_ids)
    assert is_utc_iso_8601(experiment["exported_at"])
    for game in games:
        assert is_utc_iso_8601(game["started_at"])
        assert is_utc_iso_8601(game["finished_at"])
        assert is_utc_iso_8601(game["evaluated_at"])


def test_games_pgn_holds_every_game_with_its_annotations(api: AppClient) -> None:
    game_ids = play_three_games(api)

    games = pgn_games(download(api)["games.pgn"])

    assert [game.headers["KingsTurnGameId"] for game in games] == game_ids
    assert [len(list(game.mainline())) for game in games] == [4, 4, 1]
    assert [game.errors for game in games] == [[], [], []]
    only_move = games[2].next()
    assert only_move is not None
    assert only_move.comments == ["[%eval -0.60] Inaccuracy. Best was e4."]


def test_moves_csv_has_one_judged_row_per_move(api: AppClient) -> None:
    play_three_games(api)

    columns, rows = csv_rows(download(api)["moves.csv"])

    assert columns == MOVE_COLUMNS
    assert [row["move_uci"] for row in rows] == [*FOOLS_MATE_UCI, *FOOLS_MATE_UCI, "f2f3"]
    assert [row["move_class"] for row in rows[:4]] == ["inaccuracy", "best", "blunder", "great"]
    assert [row["centipawn_loss"] for row in rows[:4]] == ["90", "10", "950", "0"]


def test_a_moves_csv_row_names_its_game_agent_and_position_with_the_evaluations(
    api: AppClient,
) -> None:
    game_ids = play_three_games(api)

    _, rows = csv_rows(download(api)["moves.csv"])

    g4 = rows[2]
    assert (g4["game_id"], g4["ply"], g4["move_number"], g4["color"]) == (
        game_ids[0],
        "3",
        "2",
        "white",
    )
    assert (g4["agent"], g4["model"], g4["harness_version"]) == (
        f"{GPT} · native-bare-v1",
        GPT,
        "native-bare-v1",
    )
    assert (g4["best_centipawns"], g4["best_mate"]) == ("-50", "")
    assert (g4["after_centipawns"], g4["after_mate"]) == ("", "1")
    assert (g4["game_status"], g4["game_phase"]) == ("finished", "opening")


def test_turns_csv_has_one_row_per_turn_forfeited_ones_too(api: AppClient) -> None:
    play_three_games(api)

    columns, rows = csv_rows(download(api)["turns.csv"])

    assert columns == TURN_COLUMNS
    assert len(rows) == 4 + 4 + 2
    forfeited = rows[-1]
    assert (forfeited["outcome"], forfeited["forfeit_reason"]) == ("forfeit", "illegal_move_limit")
    assert (forfeited["move_uci"], forfeited["move_san"]) == ("", "")
    assert (forfeited["model_calls"], forfeited["tool_calls"]) == ("3", "3")
    assert forfeited["illegal_move_attempts"] == "3"
    assert (forfeited["input_tokens"], forfeited["output_tokens"]) == ("300", "60")
    assert forfeited["latency_ms"] == "15"
    # Three gpt-4.1-mini calls of 100 x $0.40/M + 20 x $1.60/M, as a plain decimal.
    assert forfeited["cost_usd"] == "0.0002160000"
    assert forfeited["infrastructure_events"] == ""


def test_a_turn_message_keeps_its_line_breaks_in_turns_csv(api: AppClient) -> None:
    play_three_games(api)

    _, rows = csv_rows(download(api)["turns.csv"])

    assert "\n" in rows[0]["turn_message"]


def test_tool_calls_csv_has_one_row_per_tool_call(api: AppClient) -> None:
    play_three_games(api)

    columns, rows = csv_rows(download(api)["tool_calls.csv"])

    assert columns == TOOL_CALL_COLUMNS
    assert len(rows) == 4 + 5 + 4
    illegal = rows[5]  # g2: Llama's f3, then GPT's e4
    assert (illegal["name"], json.loads(illegal["arguments"])) == ("submit_move", {"move": "e4"})
    assert illegal["validity"] == "illegal_move"
    assert illegal["illegal_move_kind"] == "piece_cannot_move_there"
    assert (illegal["notation_mismatch"], illegal["nul_replaced"]) == ("", "false")
    assert rows[4]["notation_mismatch"] == "false"


def test_model_calls_jsonl_has_every_raw_request_and_response(api: AppClient) -> None:
    game_ids = play_three_games(api)
    first_turn = api.get(f"/api/games/{game_ids[0]}").json()["turns"][0]

    calls: list[dict[str, Any]] = [
        json.loads(line) for line in download(api)["model_calls.jsonl"].splitlines()
    ]

    assert len(calls) == 4 + 5 + 4
    assert [list(call) for call in calls] == [MODEL_CALL_FIELDS] * len(calls)
    assert calls[0]["raw_request"] == first_turn["model_calls"][0]["raw_request"]
    assert calls[0]["raw_response"] == first_turn["model_calls"][0]["raw_response"]
    assert (calls[0]["cost_usd"], calls[0]["price_table_version"]) == ("0.0000720000", "v2")


def test_a_game_without_an_evaluation_set_has_moves_without_a_judgement(
    database: Database,
) -> None:
    seed_slice_one(database)
    with app_client(database, FakeModelClient(submit_move(m) for m in FOOLS_MATE)) as no_referee:
        play_unevaluated(no_referee, GPT, LLAMA)
        files = download(no_referee)

    _, rows = csv_rows(files["moves.csv"])
    assert [(row["move_uci"], row["move_class"], row["accuracy"]) for row in rows] == [
        (move, "", "") for move in FOOLS_MATE_UCI
    ]
    experiment = json.loads(files["experiment.json"])
    assert experiment["evaluation_setups"] == []
    assert experiment["games"][0]["evaluated_at"] is None


def test_an_aborted_game_is_exported_with_what_aborted_it(database: Database) -> None:
    seed_slice_one(database)
    # White plays f3, then an internal error aborts Black's Turn and the Game.
    with app_client(database, FakeModelClient([submit_move("f3"), RuntimeError("boom")])) as api:
        play_unevaluated(api, GPT, LLAMA)
        files = download(api)

    _, turns = csv_rows(files["turns.csv"])
    assert [(t["game_status"], t["outcome"], t["infrastructure_events"]) for t in turns] == [
        ("aborted", "move", ""),
        ("aborted", "aborted", "internal_error"),
    ]
    _, moves = csv_rows(files["moves.csv"])
    assert [move["move_san"] for move in moves] == ["f3"]
    [game] = pgn_games(files["games.pgn"])
    assert (game.headers["Result"], game.headers["KingsTurnStatus"]) == ("*", "aborted")


def test_a_game_not_yet_over_is_listed_but_its_play_is_left_out(database: Database) -> None:
    game_id = queue_game_in_database(database)
    with app_client(database) as without_worker:
        files = download(without_worker)

    [game] = json.loads(files["experiment.json"])["games"]
    assert (game["id"], game["status"], game["result"]) == (str(game_id), "queued", None)
    assert files["games.pgn"] == ""
    assert csv_rows(files["turns.csv"]) == (TURN_COLUMNS, [])


def test_the_bundle_of_an_unknown_experiment_is_404(api: AppClient) -> None:
    response = api.get(f"/api/experiments/{UNKNOWN_ID}/export")

    assert (response.status_code, response.json()["code"]) == (404, "no_such_experiment")
