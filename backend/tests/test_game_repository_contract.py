"""The Game repository contract (#97): every adapter of ``GameRepository`` must pass these tests.

Each test runs once per adapter: the in-memory test double (``in_memory_games.py``) and the
PostgreSQL adapter. A test calls only the port's public methods, the read operation ``read_game``
included (the Game read model, #105). Guarantees that only PostgreSQL can give
(SKIP LOCKED, row locks against a sweeping worker) are in ``test_game_repository_postgres.py``.

A Game is started only by claiming a queued one (ADR-0019): the ``start`` helper queues and claims.
"""

from dataclasses import dataclass, replace
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

import chess
import pytest

from game_seats import START, Seats, in_memory_seats, postgres_seats, queue_one
from in_memory_games import InMemoryGameRepository
from kingsturn.adapters.persistence import seed
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import SqlGameRepository
from kingsturn.application.ports.games import ClaimedGame, GameNoLongerRunning
from kingsturn.domain.chess_rules import (
    GameOutcome,
    GameResult,
    IllegalMoveKind,
    Termination,
    forfeit_outcome,
)
from kingsturn.domain.games import AbortedEnding, DecidedEnding, GameSeats, GameStatus
from kingsturn.domain.turns import (
    ForfeitReason,
    InfrastructureEvent,
    InfrastructureEventKind,
    ModelCallRecord,
    ToolCallRecord,
    ToolCallValidity,
    TurnOutcome,
    TurnRecord,
)

ADAPTERS = ["in_memory", "postgres"]

AT0 = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)
ORPHANED = InfrastructureEvent(
    kind=InfrastructureEventKind.ORPHANED, message="worker died", possibly_billed=True
)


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
    game_id: UUID = queue_one(
        store.games,
        experiment_id=store.seats.experiment_id,
        white=store.seats.white,
        black=store.seats.black,
        start_fen=START,
        queued_at=queued_at,
    )
    return game_id


def start(store: Store, started_at: datetime = AT0) -> UUID:
    """A running Game: queued, then claimed. Claiming takes the oldest queued Game, so no other
    Game may be waiting that is older than this one."""
    game_id = queue(store, started_at)
    claimed = store.games.claim_next_queued(claimed_at=started_at)
    assert isinstance(claimed, ClaimedGame)
    assert claimed.game_id == game_id
    return game_id


def load(store: Store, game_id: UUID) -> Any:
    game = store.games.read_game(game_id)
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
    return GameOutcome(
        result=GameResult.BLACK_WON, termination=Termination.CHECKMATE, winner=chess.BLACK
    )


# --- queueing and the claim ---------------------------------------------------------------------


def test_a_queued_game_is_stored_as_queued_with_no_turns(store: Store) -> None:
    game = load(store, queue(store))

    assert (game.status, game.result, game.finished_at, game.turns) == ("queued", None, None, ())


def test_a_games_status_is_read_without_the_game_and_none_for_an_unknown_game(
    store: Store,
) -> None:
    queued = queue(store)
    running = start(store, at(-10))

    assert store.games.game_status(queued) == GameStatus.QUEUED
    assert store.games.game_status(running) == GameStatus.RUNNING
    assert store.games.game_status(uuid4()) is None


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


# --- the Game queue (#26) -----------------------------------------------------------------------


def seats_from(store: Store, fen: str, *, swapped: bool = False, seed: int | None = None) -> Any:
    white, black = store.seats.white, store.seats.black
    if swapped:
        white, black = black, white
    return GameSeats(store.seats.experiment_id, white, black, fen, seed=seed)


def test_games_queued_together_are_claimed_in_the_order_given(store: Store) -> None:
    fens = [chess.Board().fen(), chess.Board("8/8/8/8/8/8/8/K6k w - - 0 1").fen()] * 2
    batch = [seats_from(store, fen, swapped=i % 2 == 1) for i, fen in enumerate(fens)]

    ids = store.games.queue_games(batch, queued_at=AT0)

    claims = [store.games.claim_next_queued(claimed_at=at(1)) for _ in batch]
    assert [claim.game_id for claim in claims] == ids
    assert [(c.white.id, c.start_fen) for c in claims] == [(s.white.id, s.start_fen) for s in batch]


def test_a_queued_seed_is_carried_by_the_claim_and_read_with_the_game(store: Store) -> None:
    [game_id] = store.games.queue_games([seats_from(store, START, seed=1234)], queued_at=AT0)

    claimed = store.games.claim_next_queued(claimed_at=at(1))

    assert claimed is not None
    assert claimed.seed == 1234
    assert load(store, game_id).seed == 1234


def test_the_queue_status_names_the_running_game_counts_the_queued_and_sums_spend(
    store: Store,
) -> None:
    idle = store.games.queue_status()
    assert (idle.running, idle.queued, idle.spend_usd, idle.stop_requested) == (
        None,
        0,
        Decimal(0),
        False,
    )
    first = start(store, at(0))
    store.games.add_turn(
        first,
        turn_on(
            store,
            chess.Board(START),
            model_calls=[priced_call(1, "0.25", "v1"), unpriced_call(2)],
        ),
    )
    queue(store, at(1))
    queue(store, at(2))

    status = store.games.queue_status()

    assert status.running is not None
    assert (status.running.game_id, status.running.white_name, status.running.black_name) == (
        first,
        store.seats.white.name,
        store.seats.black.name,
    )
    assert (status.queued, status.spend_usd) == (2, Decimal("0.25"))


def test_a_whole_dollar_spend_reads_as_a_plain_decimal(store: Store) -> None:
    game_id = start(store)
    store.games.add_turn(
        game_id, turn_on(store, chess.Board(START), model_calls=[priced_call(1, "10", "v1")])
    )

    spend = store.games.queue_status().spend_usd

    assert spend == Decimal(10)
    assert "E" not in str(spend)  # served as a decimal string, never "1E+1"


# --- what the Spending caps read (#27) -----------------------------------------------------------


def test_the_next_queued_game_is_read_without_claiming_it(store: Store) -> None:
    assert store.games.next_queued() is None
    start(store, at(0))
    store.games.queue_games(
        [seats_from(store, START, swapped=True, seed=7), seats_from(store, START)], queued_at=at(1)
    )

    first = store.games.next_queued()
    again = store.games.next_queued()

    assert first == again
    assert first is not None
    assert (first.experiment_id, first.white.id, first.black.id, first.seed) == (
        store.seats.experiment_id,
        store.seats.black.id,
        store.seats.white.id,
        7,
    )
    assert store.games.queue_status().queued == 2


def test_spend_is_summed_per_experiment_and_over_all_games(store: Store) -> None:
    assert store.games.spend_usd() == Decimal(0)
    first = start(store, at(0))
    store.games.add_turn(
        first,
        turn_on(
            store,
            chess.Board(START),
            model_calls=[priced_call(1, "0.25", "v1"), unpriced_call(2)],
        ),
    )
    other_experiment = replace(seats_from(store, START), experiment_id=seed.V2_EXPERIMENT_ID)
    [second] = store.games.queue_games([other_experiment], queued_at=at(1))
    assert store.games.claim_next_queued(claimed_at=at(1)).game_id == second
    store.games.add_turn(
        second, turn_on(store, chess.Board(START), model_calls=[priced_call(1, "0.50", "v1")])
    )

    assert store.games.spend_usd(store.seats.experiment_id) == Decimal("0.25")
    assert store.games.spend_usd(seed.V2_EXPERIMENT_ID) == Decimal("0.50")
    assert store.games.spend_usd() == Decimal("0.75")


def test_an_agents_measured_cost_per_turn_is_the_mean_of_its_fully_priced_turns(
    store: Store,
) -> None:
    white, black = store.seats.white.id, store.seats.black.id
    assert store.games.measured_cost_per_turn([white, black]) == {}
    game_id = start(store)
    board = chess.Board(START)
    turns = [
        ("e4", [priced_call(1, "0.10", "v1")]),  # White
        ("e5", [unpriced_call(1)]),  # Black: unpriced, so not measured
        ("Nf3", [priced_call(1, "0.10", "v1"), priced_call(2, "0.20", "v1")]),  # White
        ("Nc6", []),  # Black: no model call, nothing to measure
        ("Bb5", [priced_call(1, "0.05", "v1"), unpriced_call(2)]),  # White: partly unpriced
    ]
    for san, calls in turns:
        store.games.add_turn(game_id, turn_on(store, board, model_calls=calls))
        board.push_san(san)

    measured = store.games.measured_cost_per_turn([white, black])

    assert measured == {white: Decimal("0.20")}  # (0.10 + 0.30) / 2


def test_stop_after_current_is_stored_until_the_queue_is_resumed(store: Store) -> None:
    assert store.games.stop_requested() is False

    store.games.stop_after_current()
    assert store.games.stop_requested() is True
    assert store.games.queue_status().stop_requested is True

    store.games.resume()
    assert store.games.stop_requested() is False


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
    assert (load(store, queued).status, load(store, queued).turns) == ("queued", ())


# --- the Game read model (#105): what a Game reads back as, one field family at a time ------------


def read(store: Store, game_id: UUID) -> Any:
    """The Game read model of ``game_id`` (CONTEXT.md: Game read model)."""
    game = store.games.read_game(game_id)
    assert game is not None
    return game


def turn_on(
    store: Store, board: chess.Board, outcome: TurnOutcome | None = TurnOutcome.MOVE, **fields: Any
) -> TurnRecord:
    """A Turn of the side to move on ``board``, carrying ``fields`` as the Agent loop records it."""
    white = board.turn == chess.WHITE
    agent = store.seats.white if white else store.seats.black
    return TurnRecord(
        ply=len(board.move_stack) + 1,
        color="white" if white else "black",
        agent_id=agent.id,
        fen_before=board.fen(),
        turn_message="your move",
        outcome=outcome,
        **fields,
    )


def test_the_read_model_holds_the_game_header_and_both_agents(store: Store) -> None:
    game_id = start(store, at(3))

    header = read(store, game_id)

    assert (header.id, header.experiment_id, header.start_fen, header.started_at) == (
        game_id,
        store.seats.experiment_id,
        START,
        at(3),
    )
    assert [(a.id, a.name, a.model) for a in (header.white, header.black)] == [
        (a.id, a.name, a.model) for a in (store.seats.white, store.seats.black)
    ]
    assert (header.status, header.result, header.termination, header.pgn, header.finished_at) == (
        "running",
        None,
        None,
        None,
        None,
    )
    assert header.turns == ()

    store.games.close_game(
        game_id,
        DecidedEnding(checkmate_outcome()),
        pgn='[Result "0-1"]\n\n0-1',
        finished_at=at(5),
    )

    closed = read(store, game_id)
    assert (closed.status, closed.result, closed.termination, closed.forfeit_reason) == (
        "finished",
        "0-1",
        "checkmate",
        None,
    )
    assert (closed.pgn, closed.finished_at) == ('[Result "0-1"]\n\n0-1', at(5))


def test_a_running_game_reads_with_the_turns_stored_so_far(store: Store) -> None:
    game_id = start(store)
    play(store, game_id, chess.Board(START), "f3")

    game = read(store, game_id)

    assert (game.status, game.result, game.finished_at) == ("running", None, None)
    assert [t.move_san for t in game.turns] == ["f3"]


def test_each_turn_reads_back_its_position_outcome_move_and_forfeit(store: Store) -> None:
    game_id = start(store)
    board = chess.Board(START)
    play(store, game_id, board, "f3")
    store.games.add_turn(
        game_id,
        turn_on(
            store,
            board,
            TurnOutcome.FORFEIT,
            forfeit_reason=ForfeitReason.MODEL_CALL_LIMIT,
        ),
    )

    first, second = read(store, game_id).turns

    assert (
        first.ply,
        first.color,
        first.agent_id,
        first.fen_before,
        first.turn_message,
        first.outcome,
        first.move_uci,
        first.move_san,
        first.forfeit_reason,
    ) == (1, "white", store.seats.white.id, START, "your move", "move", "f2f3", "f3", None)
    assert (
        second.ply,
        second.color,
        second.agent_id,
        second.fen_before,
        second.outcome,
        second.move_uci,
        second.move_san,
        second.forfeit_reason,
    ) == (
        2,
        "black",
        store.seats.black.id,
        board.fen(),
        "forfeit",
        None,
        None,
        "model_call_limit",
    )


def test_model_calls_read_back_in_order_with_tokens_retries_and_cost(store: Store) -> None:
    game_id = start(store)
    priced = ModelCallRecord(
        sequence=1,
        raw_request="request 1",
        raw_response="response 1",
        input_tokens=100,
        output_tokens=20,
        reasoning_tokens=5,
        latency_ms=42,
        retries=2,
        finish_reason="tool_calls",
        cost_usd=Decimal("0.0000720000"),
        price_table_version="v1",
    )
    unpriced = ModelCallRecord(
        sequence=2,
        raw_request="request 2",
        raw_response="response 2",
        input_tokens=7,
        output_tokens=3,
        reasoning_tokens=0,
        latency_ms=9,
        retries=0,
        finish_reason=None,
    )
    store.games.add_turn(
        game_id, turn_on(store, chess.Board(START), model_calls=[priced, unpriced])
    )

    [turn] = read(store, game_id).turns

    assert [
        (
            c.sequence,
            c.raw_request,
            c.raw_response,
            c.input_tokens,
            c.output_tokens,
            c.reasoning_tokens,
            c.latency_ms,
            c.retries,
            c.finish_reason,
            c.cost_usd,
            c.price_table_version,
            c.nul_replaced,
        )
        for c in turn.model_calls
    ] == [
        (
            1,
            "request 1",
            "response 1",
            100,
            20,
            5,
            42,
            2,
            "tool_calls",
            Decimal("0.000072"),
            "v1",
            False,
        ),
        (2, "request 2", "response 2", 7, 3, 0, 9, 0, None, None, None, False),
    ]


def test_raw_requests_and_responses_are_read_back_exactly_as_given(store: Store) -> None:
    """What was sent and received is kept as it was: Unicode and escapes included (ADR-0017)."""
    game_id = start(store)
    raw_request = '{"messages": [{"role": "user", "content": "Let me think… ♞ \\u0000"}]}'
    raw_response = '{"content": "Let me think… ♞"}'
    call = ModelCallRecord(
        sequence=1,
        raw_request=raw_request,
        raw_response=raw_response,
        input_tokens=1,
        output_tokens=1,
        reasoning_tokens=0,
        latency_ms=1,
        retries=0,
        finish_reason="stop",
    )
    store.games.add_turn(game_id, turn_on(store, chess.Board(START), model_calls=[call]))

    [turn] = read(store, game_id).turns

    [stored] = turn.model_calls
    assert (stored.raw_request, stored.raw_response) == (raw_request, raw_response)


def test_tool_calls_read_back_with_their_validity_illegal_move_kind_and_notation_mismatch(
    store: Store,
) -> None:
    game_id = start(store)
    calls = [
        ToolCallRecord(
            sequence=1,
            model_call_sequence=1,
            call_id="call_1",
            name="submit_move",
            arguments='{"move": "e5"}',
            result="Illegal move: e5 is not a legal move in this position.",
            validity=ToolCallValidity.ILLEGAL_MOVE,
            illegal_move_kind=IllegalMoveKind.PIECE_CANNOT_MOVE_THERE,
        ),
        ToolCallRecord(
            sequence=2,
            model_call_sequence=2,
            call_id="call_2",
            name="no_such_tool",
            arguments="{}",
            result="Malformed tool call: there is no tool named no_such_tool.",
            validity=ToolCallValidity.MALFORMED,
        ),
        ToolCallRecord(
            sequence=3,
            model_call_sequence=3,
            call_id="call_3",
            name="submit_move",
            arguments='{"move": "f3"}',
            result="Move accepted: f3.",
            validity=ToolCallValidity.VALID,
            notation_mismatch=False,
        ),
        ToolCallRecord(
            sequence=4,
            model_call_sequence=4,
            call_id="call_4",
            name="submit_move",
            arguments='{"move": "Qxh4#"}',
            result="Move accepted: Qh4#.",
            validity=ToolCallValidity.VALID,
            notation_mismatch=True,
        ),
        ToolCallRecord(
            sequence=5,
            model_call_sequence=4,
            call_id="call_5",
            name="submit_move",
            arguments='{"move": "Nf3"}',
            result="Only one move is played per Turn.",
            validity=ToolCallValidity.SKIPPED,
        ),
    ]
    store.games.add_turn(game_id, turn_on(store, chess.Board(START), tool_calls=calls))

    [turn] = read(store, game_id).turns

    assert [
        (
            c.sequence,
            c.model_call_sequence,
            c.call_id,
            c.name,
            c.arguments,
            c.result,
            c.validity,
            c.illegal_move_kind,
            c.notation_mismatch,
        )
        for c in turn.tool_calls
    ] == [
        (
            1,
            1,
            "call_1",
            "submit_move",
            '{"move": "e5"}',
            "Illegal move: e5 is not a legal move in this position.",
            "illegal_move",
            "piece_cannot_move_there",
            None,
        ),
        (
            2,
            2,
            "call_2",
            "no_such_tool",
            "{}",
            "Malformed tool call: there is no tool named no_such_tool.",
            "malformed",
            None,
            None,
        ),
        (
            3,
            3,
            "call_3",
            "submit_move",
            '{"move": "f3"}',
            "Move accepted: f3.",
            "valid",
            None,
            False,
        ),
        (
            4,
            4,
            "call_4",
            "submit_move",
            '{"move": "Qxh4#"}',
            "Move accepted: Qh4#.",
            "valid",
            None,
            True,
        ),
        (
            5,
            4,
            "call_5",
            "submit_move",
            '{"move": "Nf3"}',
            "Only one move is played per Turn.",
            "skipped",
            None,
            None,
        ),
    ]
    assert all(c.nul_replaced is False for c in turn.tool_calls)


def test_infrastructure_events_read_back_with_every_field(store: Store) -> None:
    game_id = start(store)
    retried = InfrastructureEvent(
        kind=InfrastructureEventKind.TRANSIENT_FAILURE,
        message="HTTP 429: rate limited",
        model_call_sequence=1,
        status_code=429,
        retry_after_seconds=1.5,
        latency_ms=3,
        possibly_billed=True,
        raw_request="request",
        raw_response='{"error": 429}',
    )
    internal = InfrastructureEvent(
        kind=InfrastructureEventKind.INTERNAL_ERROR, message="RuntimeError: boom"
    )
    store.games.add_turn(
        game_id,
        turn_on(
            store,
            chess.Board(START),
            TurnOutcome.ABORTED,
            infrastructure_events=[retried, internal],
        ),
    )

    [turn] = read(store, game_id).turns

    assert [
        (
            e.sequence,
            e.model_call_sequence,
            e.kind,
            e.message,
            e.status_code,
            e.retry_after_seconds,
            e.latency_ms,
            e.possibly_billed,
            e.raw_request,
            e.raw_response,
            e.nul_replaced,
        )
        for e in turn.infrastructure_events
    ] == [
        (
            1,
            1,
            "transient_failure",
            "HTTP 429: rate limited",
            429,
            1.5,
            3,
            True,
            "request",
            '{"error": 429}',
            False,
        ),
        (2, None, "internal_error", "RuntimeError: boom", None, None, 0, False, None, None, False),
    ]


def priced_call(sequence: int, cost: str, version: str) -> ModelCallRecord:
    return ModelCallRecord(
        sequence=sequence,
        raw_request="request",
        raw_response="response",
        input_tokens=100,
        output_tokens=20,
        reasoning_tokens=0,
        latency_ms=1,
        retries=0,
        finish_reason="stop",
        cost_usd=Decimal(cost),
        price_table_version=version,
    )


def unpriced_call(sequence: int) -> ModelCallRecord:
    return ModelCallRecord(
        sequence=sequence,
        raw_request="request",
        raw_response="response",
        input_tokens=10,
        output_tokens=5,
        reasoning_tokens=0,
        latency_ms=1,
        retries=0,
        finish_reason="stop",
    )


def test_a_turn_reads_back_its_totals_and_the_sum_of_its_call_costs(store: Store) -> None:
    game_id = start(store)
    store.games.add_turn(
        game_id,
        turn_on(
            store,
            chess.Board(START),
            model_calls=[
                ModelCallRecord(
                    sequence=1,
                    raw_request="request",
                    raw_response="response",
                    input_tokens=100,
                    output_tokens=20,
                    reasoning_tokens=5,
                    latency_ms=1,
                    retries=0,
                    finish_reason="stop",
                    cost_usd=Decimal("0.0000720000"),
                    price_table_version="v1",
                ),
                priced_call(2, "0.0000100000", "v1"),
            ],
            tool_calls=[
                ToolCallRecord(
                    sequence=1,
                    model_call_sequence=1,
                    call_id="call_1",
                    name="submit_move",
                    arguments='{"move": "e5"}',
                    result="Illegal move",
                    validity=ToolCallValidity.ILLEGAL_MOVE,
                    illegal_move_kind=IllegalMoveKind.PIECE_CANNOT_MOVE_THERE,
                ),
                ToolCallRecord(
                    sequence=2,
                    model_call_sequence=2,
                    call_id="call_2",
                    name="no_such_tool",
                    arguments="{}",
                    result="Malformed",
                    validity=ToolCallValidity.MALFORMED,
                ),
            ],
        ),
    )

    [turn] = read(store, game_id).turns

    assert (
        turn.model_call_count,
        turn.illegal_move_attempts,
        turn.malformed_tool_calls,
        turn.input_tokens,
        turn.output_tokens,
        turn.reasoning_tokens,
        turn.cost_usd,
    ) == (2, 1, 1, 200, 40, 5, Decimal("0.000082"))


def test_a_game_costs_the_sum_of_its_turns_and_lists_the_price_table_versions_used(
    store: Store,
) -> None:
    game_id = start(store)
    board = chess.Board(START)
    store.games.add_turn(
        game_id,
        turn_on(
            store,
            board,
            model_calls=[priced_call(1, "0.000072", "v2")],
            move_uci="f2f3",
            move_san="f3",
        ),
    )
    board.push_san("f3")
    store.games.add_turn(
        game_id,
        turn_on(
            store,
            board,
            model_calls=[priced_call(1, "0.000010", "v1")],
            move_uci="e7e5",
            move_san="e5",
        ),
    )

    game = read(store, game_id)

    assert [t.cost_usd for t in game.turns] == [Decimal("0.000072"), Decimal("0.000010")]
    assert game.cost_usd == Decimal("0.000082")
    assert game.price_table_versions == ["v1", "v2"]


def test_an_unpriced_call_makes_its_turn_and_the_game_cost_unknown(store: Store) -> None:
    game_id = start(store)
    board = chess.Board(START)
    store.games.add_turn(
        game_id,
        turn_on(
            store,
            board,
            model_calls=[priced_call(1, "0.000072", "v1")],
            move_uci="f2f3",
            move_san="f3",
        ),
    )
    board.push_san("f3")
    store.games.add_turn(game_id, turn_on(store, board, model_calls=[unpriced_call(1)]))

    game = read(store, game_id)

    assert [t.cost_usd for t in game.turns] == [Decimal("0.000072"), None]
    assert game.cost_usd is None
    assert game.price_table_versions == ["v1"]


# --- the Turn in progress (#123) ----------------------------------------------------------------


def test_a_running_game_reads_with_the_tool_calls_of_its_turn_in_progress(store: Store) -> None:
    game_id = start(store)
    board = chess.Board(START)
    play(store, game_id, board, "f3")
    in_progress = turn_on(
        store,
        board,
        outcome=None,
        model_calls=[unpriced_call(1), unpriced_call(2)],
        tool_calls=[
            ToolCallRecord(
                sequence=1,
                model_call_sequence=1,
                call_id="call_1",
                name="submit_move",
                arguments='{"move": "e4"}',
                result="Illegal move: e4 is not a legal move in this position.",
                validity=ToolCallValidity.ILLEGAL_MOVE,
                illegal_move_kind=IllegalMoveKind.PIECE_CANNOT_MOVE_THERE,
            ),
            ToolCallRecord(
                sequence=2,
                model_call_sequence=2,
                call_id="call_2",
                name="list_legal_moves",
                arguments="{}",
                result="a6 a5 b6 b5",
                validity=ToolCallValidity.VALID,
            ),
        ],
    )

    store.games.save_turn_in_progress(game_id, in_progress)

    game = read(store, game_id)
    assert [t.move_san for t in game.turns] == ["f3"]
    progress = game.turn_in_progress
    assert (progress.ply, progress.color, progress.agent_id, progress.model_call_count) == (
        2,
        "black",
        store.seats.black.id,
        2,
    )
    assert [
        (c.sequence, c.name, c.arguments, c.validity, c.illegal_move_kind)
        for c in progress.tool_calls
    ] == [
        (1, "submit_move", '{"move": "e4"}', "illegal_move", "piece_cannot_move_there"),
        (2, "list_legal_moves", "{}", "valid", None),
    ]


def test_storing_the_turn_replaces_its_turn_in_progress(store: Store) -> None:
    game_id = start(store)
    board = chess.Board(START)
    store.games.save_turn_in_progress(game_id, turn_on(store, board, outcome=None))

    play(store, game_id, board, "f3")

    game = read(store, game_id)
    assert game.turn_in_progress is None
    assert [t.move_san for t in game.turns] == ["f3"]


def test_a_closed_game_has_no_turn_in_progress_and_gains_none(store: Store) -> None:
    game_id = start(store)
    board = chess.Board(START)
    store.games.save_turn_in_progress(game_id, turn_on(store, board, outcome=None))
    store.games.close_game(game_id, AbortedEnding(), pgn="*", finished_at=at(1))

    store.games.save_turn_in_progress(game_id, turn_on(store, board, outcome=None))

    game = read(store, game_id)
    assert (game.status, game.turn_in_progress) == ("aborted", None)


def interrupted_turn(store: Store, board: chess.Board) -> TurnRecord:
    """A Turn under way, as the Agent loop has built it so far: a priced model call after a retried
    failure, an Illegal move attempt, and a second (unpriced) model call."""
    return turn_on(
        store,
        board,
        outcome=None,
        model_calls=[priced_call(1, "0.000072", "v1"), unpriced_call(2)],
        tool_calls=[
            ToolCallRecord(
                sequence=1,
                model_call_sequence=1,
                call_id="call_1",
                name="submit_move",
                arguments='{"move": "e4"}',
                result="Illegal move: e4 is not a legal move in this position.",
                validity=ToolCallValidity.ILLEGAL_MOVE,
                illegal_move_kind=IllegalMoveKind.PIECE_CANNOT_MOVE_THERE,
            )
        ],
        infrastructure_events=[
            InfrastructureEvent(
                kind=InfrastructureEventKind.TRANSIENT_FAILURE,
                message="HTTP 429: rate limited",
                model_call_sequence=1,
                status_code=429,
                retry_after_seconds=1.5,
                latency_ms=3,
                possibly_billed=False,
                raw_response='{"error": {"code": "429"}}',
            )
        ],
    )


def test_running_games_carry_the_full_record_of_their_turn_in_progress(store: Store) -> None:
    """What the sweep stores when the worker died mid-Turn (#131)."""
    game_id = start(store)
    board = chess.Board(START)
    play(store, game_id, board, "f3")
    in_progress = interrupted_turn(store, board)
    store.games.save_turn_in_progress(game_id, in_progress)

    [running] = store.games.running_games()

    assert running.turn_in_progress == in_progress


def test_running_games_without_a_turn_in_progress_carry_none(store: Store) -> None:
    game_id = start(store)
    board = chess.Board(START)
    store.games.save_turn_in_progress(game_id, interrupted_turn(store, board))
    play(store, game_id, board, "f3")

    [running] = store.games.running_games()

    assert running.turn_in_progress is None
