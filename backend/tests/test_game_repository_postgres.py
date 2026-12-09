"""The Game repository guarantees only PostgreSQL can give (#97).

Claims never overlap (``FOR UPDATE SKIP LOCKED``), and a write to a Game waits for whoever holds
its row (the runner, or a sweeping worker). The in-memory adapter has no locks, so these stay here;
the behaviour both adapters share is in ``test_game_repository_contract.py``.
"""

import time
from concurrent.futures import ThreadPoolExecutor
from uuid import UUID

from sqlalchemy import select, text, update
from sqlalchemy.orm import Session

from clocks import now
from game_seats import START, in_memory_seats, postgres_seats, queue_one
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import SqlGameRepository
from kingsturn.adapters.persistence.tables import GameRow
from kingsturn.application.game_lifecycle import GameLifecycle


def test_workers_claiming_at_the_same_time_never_take_the_same_game(database: Database) -> None:
    seats = postgres_seats(database)
    games = SqlGameRepository(database)
    queued = {
        queue_one(
            games,
            experiment_id=seats.experiment_id,
            white=seats.white,
            black=seats.black,
            start_fen=START,
            queued_at=now(),
        )
        for _ in range(6)
    }

    def claim(_: int) -> UUID | None:
        claimed = SqlGameRepository(database).claim_next_queued(claimed_at=now())
        return claimed.game_id if claimed else None

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(claim, range(12)))

    taken = [game_id for game_id in results if game_id is not None]
    assert len(taken) == len(set(taken)) == 6
    assert set(taken) == queued


def test_the_in_memory_seats_match_the_seeded_database(database: Database) -> None:
    """The in-memory seats copy the seed's values by hand; this keeps them from drifting apart."""
    assert in_memory_seats() == postgres_seats(database)


def _wait_until_a_query_waits_for_a_lock(database: Database) -> None:
    """Block until the sweep's locking statement is waiting on the Game's row lock (or give up).

    Scoped to the sweep's statement: the Game select that ``close_game`` locks. Its text
    starts ``SELECT games.id``; the ``FOR UPDATE`` sits past the 1024 bytes ``pg_stat_activity``
    keeps of a query, so the filter cannot look for it. Another connection waiting on a lock
    therefore cannot satisfy the poll.

    PostgreSQL announces nothing when a statement starts to wait for a lock, so the test asks
    ``pg_stat_activity`` again at once: each query's round trip paces the polls, with no sleep
    between them (#162). The deadline only bounds a failing test.
    """
    deadline = time.monotonic() + 10
    waiting = text(
        "SELECT query FROM pg_stat_activity "
        "WHERE wait_event_type = 'Lock' AND datname = current_database() "
        "AND pid <> pg_backend_pid() AND query ILIKE 'SELECT games.id%'"
    )
    seen: list[str] = []
    while time.monotonic() < deadline:
        # A new connection per poll: Postgres caches pg_stat_activity within one transaction.
        with database.engine.connect() as connection:
            seen = [row[0] for row in connection.execute(waiting)]
        if seen:
            return
    raise AssertionError(f"the sweep never waited for the Game's row lock; saw {seen!r}")


def test_a_sweep_waits_for_the_runner_that_holds_the_game_row(database: Database) -> None:
    """The runner finishes a Game while the sweep reads it as running: the sweep must not abort it.

    The sweep's read of the Game is not locked, so it still lists the Game as running. Its write
    takes the row lock and checks the status again, and by then the runner has finished the Game.
    """
    seats = postgres_seats(database)
    games = SqlGameRepository(database)
    game_id = queue_one(
        games,
        experiment_id=seats.experiment_id,
        white=seats.white,
        black=seats.black,
        start_fen=START,
        queued_at=now(),
    )
    claimed = games.claim_next_queued(claimed_at=now())  # the only way a Game starts (ADR-0019)
    assert claimed is not None
    assert claimed.game_id == game_id

    runner = Session(database.engine)
    runner.begin()
    with ThreadPoolExecutor(max_workers=1) as pool:
        try:
            runner.scalars(
                select(GameRow).where(GameRow.id == game_id).with_for_update(of=GameRow)
            ).one()
            runner.execute(
                update(GameRow)
                .where(GameRow.id == game_id)
                .values(
                    status="finished",
                    result="0-1",
                    termination="checkmate",
                    pgn="0-1",
                    finished_at=now(),
                )
            )
            sweep = pool.submit(GameLifecycle(games, now).sweep_orphaned)
            _wait_until_a_query_waits_for_a_lock(database)
        finally:
            runner.commit()  # releases the row lock whatever happened above
            runner.close()
        swept = sweep.result(timeout=10)

    game = games.read_game(game_id)
    assert game is not None
    assert swept == []
    assert (game.status, game.result, game.termination) == ("finished", "0-1", "checkmate")
    assert game.turns == ()
