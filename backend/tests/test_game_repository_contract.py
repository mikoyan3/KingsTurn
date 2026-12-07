"""The Game repository contract (#97): every adapter of ``GameRepository`` must pass these tests.

Each test runs once per adapter: the in-memory test double (``in_memory_games.py``) and the
PostgreSQL adapter. A test calls only the port's public methods, plus ``load_game``, the read both
adapters offer to tests (the port has no read method). Guarantees that only PostgreSQL can give
(SKIP LOCKED, row locks against a sweeping worker) are in ``test_game_repository_postgres.py``.

A Game is started only by claiming a queued one (ADR-0019): the ``start`` helper queues and claims.
"""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

import chess
import pytest

from game_seats import START, Seats, in_memory_seats, postgres_seats
from in_memory_games import InMemoryGameRepository
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import SqlGameRepository
from kingsturn.application.ports.games import ClaimedGame, GameNoLongerRunning
from kingsturn.domain.chess_rules import GameOutcome, Termination, forfeit_outcome
from kingsturn.domain.games import AbortedEnding, DecidedEnding
from kingsturn.domain.turns import ForfeitReason, InfrastructureEvent, TurnOutcome, TurnRecord

ADAPTERS = ["in_memory", "postgres"]

AT0 = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)
ORPHANED = InfrastructureEvent(kind="orphaned", message="worker died", possibly_billed=True)


def at(seconds: int) -> datetime:
    return AT0 + timedelta(seconds=seconds)


@dataclass(frozen=True)
class Store:
    """An adapter under test, with the Experiment and Agents its Games are played by."""

    games: Any
    seats: Seats


@pytest.fixture(params=ADAPTERS)
def store(request: pytest.FixtureRequest) -> Store:
    if request.param == "in_memory":
        return Store(InMemoryGameRepository(), in_memory_seats())
    database: Database = request.getfixturevalue("database")
    return Store(SqlGameRepository(database), postgres_seats(database))


def queue(store: Store, queued_at: datetime = AT0) -> UUID:
    return store.games.queue_game(
        experiment_id=store.seats.experiment_id,
        white=store.seats.white,
        black=store.seats.black,
        start_fen=START,
        queued_at=queued_at,
    )


def start(store: Store, started_at: datetime = AT0) -> UUID:
    """A running Game: queued, then claimed. Claiming takes the oldest queued Game, so no other
    Game may be waiting that is older than this one."""
    game_id = queue(store, started_at)
    claimed = store.games.claim_next_queued(claimed_at=started_at)
    assert isinstance(claimed, ClaimedGame)
    assert claimed.game_id == game_id
    return game_id


def load(store: Store, game_id: UUID) -> Any:
    game = store.games.load_game(game_id)
    assert game is not None
    return game


def play(store: Store, game_id: UUID, board: chess.Board, san: str) -> None:
    """Store the Turn in which the side to move on ``board`` plays ``san``."""
    white = board.turn == chess.WHITE
    agent = store.seats.white if white else store.seats.black
    turn = TurnRecord(
        ply=len(board.move_stack) + 1,
        color="white" if white else "black",
        agent_id=agent.id,
        fen_before=board.fen(),
        turn_message="your move",
        outcome=TurnOutcome.MOVE,
    )
    move = board.push_san(san)
    turn.move_uci, turn.move_san = move.uci(), san
    store.games.add_turn(game_id, turn)


def aborted_turn(store: Store, board: chess.Board) -> TurnRecord:
    """A Turn that ended as aborted, carrying the orphaned event (what the sweep stores)."""
    white = board.turn == chess.WHITE
    return TurnRecord(
        ply=len(board.move_stack) + 1,
        color="white" if white else "black",
        agent_id=(store.seats.white if white else store.seats.black).id,
        fen_before=board.fen(),
        turn_message="",
        outcome=TurnOutcome.ABORTED,
        infrastructure_events=[ORPHANED],
    )


def decisive_outcome() -> GameOutcome:
    return forfeit_outcome(chess.WHITE)  # White forfeits, so Black wins: "0-1"


def checkmate_outcome() -> GameOutcome:
    return GameOutcome(result="0-1", termination=Termination.CHECKMATE, winner=chess.BLACK)


# --- queueing and the claim ---------------------------------------------------------------------


def test_a_queued_game_is_stored_as_queued_with_no_turns(store: Store) -> None:
    game = load(store, queue(store))

    assert (game.status, game.result, game.finished_at, game.turns) == ("queued", None, None, [])


def test_claiming_takes_the_oldest_queued_game_and_marks_it_running(store: Store) -> None:
    newest = queue(store, at(10))
    oldest = queue(store, at(0))

    claimed = store.games.claim_next_queued(claimed_at=at(20))

    assert isinstance(claimed, ClaimedGame)
    assert claimed.game_id == oldest
    assert (claimed.white.id, claimed.black.id) == (store.seats.white.id, store.seats.black.id)
    assert claimed.white.harness.name == "native-bare-v1"
    assert claimed.experiment_id == store.seats.experiment_id
    assert claimed.start_fen == START
    assert (load(store, oldest).status, load(store, newest).status) == ("running", "queued")


def test_each_queued_game_is_claimed_exactly_once(store: Store) -> None:
    first, second = queue(store, at(0)), queue(store, at(1))

    claims = [store.games.claim_next_queued(claimed_at=at(2)) for _ in range(3)]

    assert [c.game_id if c else None for c in claims] == [first, second, None]


# --- starting, writing and closing a Game -------------------------------------------------------


def test_turns_are_stored_in_ply_order_with_their_moves(store: Store) -> None:
    game_id = start(store)
    board = chess.Board(START)
    play(store, game_id, board, "f3")
    play(store, game_id, board, "e5")

    game = load(store, game_id)

    assert [(t.ply, t.color, t.outcome, t.move_san) for t in game.turns] == [
        (1, "white", "move", "f3"),
        (2, "black", "move", "e5"),
    ]
    assert game.status == "running"


def test_closing_a_game_by_forfeit_records_its_result_termination_reason_and_pgn(
    store: Store,
) -> None:
    game_id = start(store)

    store.games.close_game(
        game_id,
        DecidedEnding(decisive_outcome(), ForfeitReason.ILLEGAL_MOVE_LIMIT),
        pgn='[Result "0-1"]\n\n0-1',
        finished_at=at(5),
    )

    game = load(store, game_id)
    assert (game.status, game.result, game.termination, game.forfeit_reason) == (
        "finished",
        "0-1",
        str(Termination.FORFEIT),
        "illegal_move_limit",
    )
    assert (game.pgn, game.finished_at) == ('[Result "0-1"]\n\n0-1', at(5))


def test_closing_a_game_by_the_rules_records_its_result_termination_and_pgn(store: Store) -> None:
    game_id = start(store)

    store.games.close_game(
        game_id,
        DecidedEnding(checkmate_outcome()),
        pgn='[Result "0-1"]\n\n0-1',
        finished_at=at(5),
    )

    game = load(store, game_id)
    assert (game.status, game.result, game.termination, game.forfeit_reason) == (
        "finished",
        "0-1",
        str(Termination.CHECKMATE),
        None,
    )
    assert (game.pgn, game.finished_at) == ('[Result "0-1"]\n\n0-1', at(5))


def test_aborting_a_game_records_no_result(store: Store) -> None:
    game_id = start(store)

    store.games.close_game(game_id, AbortedEnding(), pgn="*", finished_at=at(5))

    game = load(store, game_id)
    assert (game.status, game.result, game.termination, game.pgn, game.finished_at) == (
        "aborted",
        None,
        None,
        "*",
        at(5),
    )


def test_an_aborted_game_stores_the_turn_under_way_with_its_event(store: Store) -> None:
    game_id = start(store)
    board = chess.Board(START)
    play(store, game_id, board, "f3")
    turn_under_way = aborted_turn(store, board)  # board is after 1. f3: Black's Turn

    store.games.close_game(game_id, AbortedEnding(turn=turn_under_way), pgn="*", finished_at=at(5))

    game = load(store, game_id)
    assert (game.status, len(game.turns)) == ("aborted", 2)
    assert [t.outcome for t in game.turns] == ["move", "aborted"]
    assert [e.kind for e in game.turns[1].infrastructure_events] == ["orphaned"]


def test_an_aborted_game_adds_its_event_to_the_last_stored_turn(store: Store) -> None:
    game_id = start(store)
    play(store, game_id, chess.Board(START), "f3")

    store.games.close_game(game_id, AbortedEnding(event=ORPHANED), pgn="*", finished_at=at(5))

    game = load(store, game_id)
    assert (game.status, len(game.turns)) == ("aborted", 1)
    assert [e.kind for e in game.turns[0].infrastructure_events] == ["orphaned"]


def test_a_game_that_is_not_running_refuses_turns_and_closing_and_keeps_its_state(
    store: Store,
) -> None:
    finished = start(store, at(1))
    store.games.close_game(
        finished, DecidedEnding(decisive_outcome()), pgn="0-1", finished_at=at(2)
    )
    aborted = start(store, at(3))
    store.games.close_game(aborted, AbortedEnding(), pgn="*", finished_at=at(4))
    queued = queue(store, at(0))  # queued last: a claim above would have taken it
    late_turn = aborted_turn(store, chess.Board(START))

    for game_id in (queued, finished, aborted):
        before = load(store, game_id)
        with pytest.raises(GameNoLongerRunning):
            store.games.add_turn(game_id, late_turn)
        with pytest.raises(GameNoLongerRunning):
            store.games.close_game(
                game_id, DecidedEnding(decisive_outcome()), pgn="0-1", finished_at=at(9)
            )
        with pytest.raises(GameNoLongerRunning):
            store.games.close_game(game_id, AbortedEnding(), pgn="*", finished_at=at(9))
        after = load(store, game_id)
        assert (after.status, after.result, after.pgn, after.finished_at, len(after.turns)) == (
            before.status,
            before.result,
            before.pgn,
            before.finished_at,
            len(before.turns),
        )


# --- the stale-Game sweep's port operations (#68) -----------------------------------------------


def test_running_games_are_listed_oldest_first_with_the_moves_stored_so_far(store: Store) -> None:
    later = start(store, at(20))
    earlier = start(store, at(10))
    queue(store, at(0))  # queued, so not listed
    play(store, later, chess.Board(START), "f3")

    running = store.games.running_games()

    assert [(g.game_id, g.moves_uci, g.last_outcome) for g in running] == [
        (earlier, (), None),
        (later, ("f2f3",), TurnOutcome.MOVE),
    ]


def test_running_games_report_how_their_last_stored_turn_ended(store: Store) -> None:
    """A Forfeit stored before its Game was closed (#100) is visible as the last outcome."""
    game_id = start(store)
    board = chess.Board(START)
    play(store, game_id, board, "f3")
    store.games.add_turn(
        game_id,
        TurnRecord(
            ply=2,
            color="black",
            agent_id=store.seats.black.id,
            fen_before=board.fen(),
            turn_message="your move",
            outcome=TurnOutcome.FORFEIT,
            forfeit_reason=ForfeitReason.ILLEGAL_MOVE_LIMIT,
        ),
    )

    [running] = store.games.running_games()

    assert (running.game_id, running.moves_uci) == (game_id, ("f2f3",))
    assert (running.last_outcome, running.last_forfeit_reason) == (
        TurnOutcome.FORFEIT,
        ForfeitReason.ILLEGAL_MOVE_LIMIT,
    )


def test_an_orphaned_game_is_aborted_once_and_the_second_close_is_refused(
    store: Store,
) -> None:
    game_id = start(store)
    board = chess.Board(START)
    play(store, game_id, board, "f3")
    play(store, game_id, board, "e5")

    store.games.close_game(
        game_id,
        AbortedEnding(turn=aborted_turn(store, board)),
        pgn="*",
        finished_at=at(5),
    )
    with pytest.raises(GameNoLongerRunning):
        store.games.close_game(
            game_id,
            AbortedEnding(turn=aborted_turn(store, board)),
            pgn="*",
            finished_at=at(6),
        )

    game = load(store, game_id)
    assert (game.status, game.finished_at, len(game.turns)) == ("aborted", at(5), 3)
    assert store.games.running_games() == []


def test_an_orphan_abort_without_an_interrupted_turn_adds_the_event_to_the_last_turn(
    store: Store,
) -> None:
    game_id = start(store)
    play(store, game_id, chess.Board(START), "f3")

    store.games.close_game(game_id, AbortedEnding(event=ORPHANED), pgn="*", finished_at=at(5))

    game = load(store, game_id)
    assert game.status == "aborted"
    [turn] = game.turns
    assert [e.kind for e in turn.infrastructure_events] == ["orphaned"]


def test_closing_a_game_that_is_not_running_leaves_it_alone(store: Store) -> None:
    finished = start(store)
    store.games.close_game(
        finished, DecidedEnding(decisive_outcome()), pgn="0-1", finished_at=at(2)
    )
    queued = queue(store, at(0))

    for game_id in (finished, queued):
        with pytest.raises(GameNoLongerRunning):
            store.games.close_game(
                game_id,
                AbortedEnding(turn=aborted_turn(store, chess.Board(START))),
                pgn="*",
                finished_at=at(9),
            )

    assert (load(store, finished).status, load(store, finished).result) == ("finished", "0-1")
    assert (load(store, queued).status, load(store, queued).turns) == ("queued", [])
