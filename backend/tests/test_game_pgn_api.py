"""One Game as an annotated PGN file (#34), read back with python-chess's standard PGN parser."""

import io
from collections.abc import Iterator
from datetime import UTC, datetime

import chess
import chess.pgn
import pytest

from app_client import AppClient, app_client, queue_pairs
from clocks import now
from fakes import FakeModelClient, FakeReferee, submit_move
from game_seats import postgres_seats, queue_one
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import SqlGameRepository
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.domain.move_quality import EngineLine
from kingsturn.domain.opening_suite import OPENING_SUITE_V1
from known_games import FOOLS_MATE, FOOLS_MATE_LINES, FOOLS_MATE_UCI, cp
from played_experiment import G, L, play, play_unevaluated, wait_until_evaluated


@pytest.fixture
def api(database: Database) -> Iterator[AppClient]:
    seed_slice_one(database)
    with app_client(
        database,
        FakeModelClient(submit_move(move) for move in FOOLS_MATE),
        referee=FakeReferee(FOOLS_MATE_LINES),
    ) as client:
        yield client


def download_pgn(api: AppClient, game_id: str) -> chess.pgn.Game:
    """The downloaded file as the parser reads it: one Game, without a parse error."""
    response = api.get(f"/api/games/{game_id}/pgn")
    assert response.status_code == 200, response.text
    game = chess.pgn.read_game(io.StringIO(response.text))
    assert game is not None
    assert game.errors == []
    return game


def test_the_pgn_carries_each_evaluation_and_move_class(api: AppClient) -> None:
    game = download_pgn(api, play(api, G, L))

    nodes = list(game.mainline())
    assert [node.move.uci() for node in nodes] == FOOLS_MATE_UCI
    # The scripted Referee after each Move, from White's view as PGN has it: f3 leaves Black at
    # +60, e5 leaves White at -50, g4 lets Black mate in 1. A mated position has no Evaluation tag.
    assert [node.comments for node in nodes] == [
        ["[%eval -0.60] Inaccuracy. Best was e4."],
        ["[%eval -0.50] Best."],
        ["[%eval #-1] Blunder. Best was e4."],
        ["Great."],
    ]
    assert [node.nags for node in nodes] == [
        {chess.pgn.NAG_DUBIOUS_MOVE},
        set(),
        {chess.pgn.NAG_BLUNDER},
        {chess.pgn.NAG_BRILLIANT_MOVE},
    ]


def test_the_headers_name_the_game_its_players_and_how_it_ended(api: AppClient) -> None:
    game_id = play(api, G, L)
    started_at = datetime.fromisoformat(api.get(f"/api/games/{game_id}").json()["started_at"])

    headers = download_pgn(api, game_id).headers

    assert headers["White"] == f"{G} · native-bare-v1"
    assert headers["Black"] == f"{L} · native-bare-v1"
    assert headers["Result"] == "0-1"
    assert headers["Date"] == started_at.astimezone(UTC).strftime("%Y.%m.%d")
    assert headers["KingsTurnGameId"] == game_id
    assert headers["KingsTurnStatus"] == "finished"
    assert headers["KingsTurnTermination"] == "checkmate"
    assert headers["Annotator"] == "FakeFish 1, 1000000 nodes"


def test_the_pgn_is_downloaded_as_a_file(api: AppClient) -> None:
    game_id = play(api, G, L)

    response = api.get(f"/api/games/{game_id}/pgn")

    assert response.headers["content-type"].startswith("application/x-chess-pgn")
    assert response.headers["content-disposition"] == f'attachment; filename="game-{game_id}.pgn"'


def test_a_game_from_the_opening_suite_keeps_its_start_and_annotations(database: Database) -> None:
    # Pair 2 starts from the Italian Game: White plays d3 in its first Game, every other Turn is
    # forfeited by three Illegal move attempts.
    seed_slice_one(database)
    italian = OPENING_SUITE_V1.positions[1].fen
    board = chess.Board(italian)
    board.push_san("d3")
    forfeit = ["Ke5"] * 3
    lines = {
        chess.STARTING_FEN: (EngineLine("e2e4", cp(30)),),
        italian: (EngineLine("c2c3", cp(20)),),
        board.fen(): (EngineLine("g8f6", cp(-15)),),
    }
    with app_client(
        database,
        FakeModelClient(submit_move(m) for m in [*forfeit, *forfeit, "d3", *forfeit, *forfeit]),
        referee=FakeReferee(lines),
    ) as api:
        game_id = queue_pairs(api, 2)[2]["id"]
        wait_until_evaluated(api, game_id)

        game = download_pgn(api, game_id)

    assert game.board().fen() == italian
    assert [node.comments for node in game.mainline()] == [["[%eval 0.15] Good. Best was c3."]]


def test_a_game_without_an_evaluation_set_has_no_annotations(database: Database) -> None:
    seed_slice_one(database)
    with app_client(database, FakeModelClient(submit_move(m) for m in FOOLS_MATE)) as no_referee:
        game = download_pgn(no_referee, play_unevaluated(no_referee, G, L))

    assert [(node.move.uci(), node.comments) for node in game.mainline()] == [
        (move, []) for move in FOOLS_MATE_UCI
    ]


def test_a_game_not_yet_played_has_no_result(database: Database) -> None:
    seats = postgres_seats(database)
    game_id = queue_one(
        SqlGameRepository(database),
        experiment_id=seats.experiment_id,
        white=seats.white,
        black=seats.black,
        start_fen=chess.STARTING_FEN,
        queued_at=now(),
    )
    with app_client(database) as without_worker:
        game = download_pgn(without_worker, str(game_id))

    assert (game.headers["Result"], list(game.mainline())) == ("*", [])


def test_the_pgn_of_an_unknown_game_is_404(api: AppClient) -> None:
    response = api.get("/api/games/00000000-0000-4000-8000-0000000000ff/pgn")

    assert (response.status_code, response.json()["code"]) == (404, "no_such_game")
