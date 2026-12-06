"""The Game queue and the background worker (#66): claim once, play one at a time, stop cleanly.

The repository tests run against real PostgreSQL (the claim is a database operation); the worker
tests drive ``GameWorker`` directly with the fake Model, so nothing here sleeps or races.
"""

import asyncio
import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from uuid import UUID

import chess
import pytest

from fakes import FakeModelClient, Reply, submit_move
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import (
    SqlConfigurationRepository,
    SqlGameRepository,
)
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.application.game_sweep import sweep_orphaned_games
from kingsturn.application.game_worker import GameWorker
from kingsturn.application.ports.games import ClaimedGame, GameNoLongerRunning, RunningGame
from kingsturn.application.ports.model_client import ModelRequest, ModelResponse
from kingsturn.domain.chess_rules import GameOutcome, Termination
from kingsturn.domain.harness import Agent
from kingsturn.domain.turns import InfrastructureEvent, TurnOutcome, TurnRecord
from kingsturn.observability import bound_request_id

FOOLS_MATE = ["f3", "e5", "g4", "Qh4#"]
START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"


def now() -> datetime:
    return datetime.now(UTC)


class Seeded:
    """The seeded Experiment and its two Agents, with a way to queue Games between them."""

    def __init__(self, database: Database) -> None:
        seed_slice_one(database)
        configuration = SqlConfigurationRepository(database)
        self.experiment = configuration.list_experiments()[0]  # the oldest: the v1 Experiment
        white, black = (configuration.get_agent(a.id) for a in self.experiment.agents)
        assert white is not None
        assert black is not None
        self.white: Agent = white
        self.black: Agent = black
        self.games = SqlGameRepository(database)

    def queue(self) -> UUID:
        return self.games.queue_game(
            experiment_id=self.experiment.id,
            white=self.white,
            black=self.black,
            start_fen=START,
            queued_at=now(),
        )

    def worker(self, model: FakeModelClient, games: SqlGameRepository | None = None) -> GameWorker:
        return GameWorker(
            games or self.games,
            model_client=model,
            tool_server=McpToolServer(),
            now=now,
            request_context=bound_request_id,
            poll_interval_seconds=0.0,
        )

    def status_of(self, game_id: UUID) -> str:
        game = self.games.load_game(game_id)
        assert game is not None
        return game.status


@pytest.fixture
def seeded(database: Database) -> Seeded:
    return Seeded(database)


# --- the claim ----------------------------------------------------------------------------------


def test_a_queued_game_is_stored_as_queued_with_no_turns(seeded: Seeded) -> None:
    game_id = seeded.queue()

    game = seeded.games.load_game(game_id)

    assert game is not None
    assert (game.status, game.result, game.finished_at, game.turns) == ("queued", None, None, [])


def test_claiming_takes_the_oldest_queued_game_and_marks_it_running(seeded: Seeded) -> None:
    first, second = seeded.queue(), seeded.queue()

    claimed = seeded.games.claim_next_queued(claimed_at=now())

    assert isinstance(claimed, ClaimedGame)
    assert claimed.game_id == first
    assert (claimed.white.id, claimed.black.id) == (seeded.white.id, seeded.black.id)
    assert claimed.white.harness.name == "native-bare-v1"
    assert claimed.experiment_id == seeded.experiment.id
    assert claimed.start_fen == START
    assert (seeded.status_of(first), seeded.status_of(second)) == ("running", "queued")


def test_each_queued_game_is_claimed_exactly_once(seeded: Seeded) -> None:
    first, second = seeded.queue(), seeded.queue()

    claims = [seeded.games.claim_next_queued(claimed_at=now()) for _ in range(3)]

    assert [c.game_id if c else None for c in claims] == [first, second, None]


def test_workers_claiming_at_the_same_time_never_take_the_same_game(
    database: Database, seeded: Seeded
) -> None:
    queued = {seeded.queue() for _ in range(6)}

    def claim(_: int) -> UUID | None:
        claimed = SqlGameRepository(database).claim_next_queued(claimed_at=now())
        return claimed.game_id if claimed else None

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(claim, range(12)))

    taken = [game_id for game_id in results if game_id is not None]
    assert len(taken) == len(set(taken)) == 6
    assert set(taken) == queued


# --- the worker ---------------------------------------------------------------------------------


def test_run_once_with_nothing_queued_does_nothing(seeded: Seeded) -> None:
    assert asyncio.run(seeded.worker(FakeModelClient()).run_once()) is None


def test_two_queued_games_are_both_played_one_after_the_other(seeded: Seeded) -> None:
    first, second = seeded.queue(), seeded.queue()
    model = FakeModelClient(submit_move(m) for m in FOOLS_MATE * 2)
    worker = seeded.worker(model)

    async def drain() -> list[UUID | None]:
        return [await worker.run_once() for _ in range(3)]

    assert asyncio.run(drain()) == [first, second, None]
    for game_id in (first, second):
        game = seeded.games.load_game(game_id)
        assert game is not None
        assert (game.status, game.result) == ("finished", "0-1")
        assert [t.move_san for t in game.turns] == FOOLS_MATE
    assert model.remaining == 0


def test_each_game_is_played_under_its_own_request_id(
    seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    first, second = seeded.queue(), seeded.queue()
    worker = seeded.worker(FakeModelClient([RuntimeError("one"), RuntimeError("two")]))

    async def drain() -> None:
        await worker.run_once()
        await worker.run_once()

    with caplog.at_level(logging.ERROR):
        asyncio.run(drain())

    errors = [r for r in caplog.records if r.exc_info and r.name.startswith("kingsturn")]
    assert [getattr(r, "request_id", None) for r in errors] == [f"game-{first}", f"game-{second}"]


class StorageFailsOnce(SqlGameRepository):
    """Fails to store the first Turn it is given."""

    failed = False

    def add_turn(self, game_id: UUID, turn: TurnRecord) -> None:
        if not self.failed:
            self.failed = True
            raise ConnectionError("database went away")
        super().add_turn(game_id, turn)


def test_a_game_that_fails_does_not_stop_the_worker(
    database: Database, seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    broken, fine = seeded.queue(), seeded.queue()

    async def stop_when_idle(_: float) -> None:
        raise asyncio.CancelledError  # only reached once the queue is empty

    worker = GameWorker(
        StorageFailsOnce(database),
        model_client=FakeModelClient(submit_move(m) for m in ["e4", *FOOLS_MATE]),  # e4: lost
        tool_server=McpToolServer(),
        now=now,
        poll_interval_seconds=1.0,
        sleep=stop_when_idle,
    )

    with pytest.raises(asyncio.CancelledError):
        asyncio.run(worker.run_forever())

    assert (seeded.status_of(broken), seeded.status_of(fine)) == ("aborted", "finished")
    assert any(f"Game {broken}" in r.getMessage() for r in caplog.records)


class NeverAnswers(FakeModelClient):
    """Blocks on its first model call, signalling that the Game is under way."""

    def __init__(self) -> None:
        super().__init__()
        self.started = asyncio.Event()

    async def complete(self, request: ModelRequest) -> ModelResponse:
        self.started.set()
        await asyncio.Event().wait()
        raise AssertionError("unreachable")


def test_stopping_the_worker_mid_game_leaves_the_game_running(seeded: Seeded) -> None:
    game_id = seeded.queue()

    async def scenario() -> None:
        model = NeverAnswers()
        task = asyncio.create_task(seeded.worker(model).run_forever())
        await model.started.wait()
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

    asyncio.run(scenario())

    game = seeded.games.load_game(game_id)
    assert game is not None
    assert (game.status, game.finished_at) == ("running", None)


# --- the stale-Game sweep (#68) -----------------------------------------------------------------


def _create_running(seeded: Seeded) -> UUID:
    return seeded.games.create_game(
        experiment_id=seeded.experiment.id,
        white=seeded.white,
        black=seeded.black,
        start_fen=START,
        started_at=now(),
    )


def _running_game_after_f3_e5(seeded: Seeded) -> UUID:
    """A Game a dead process left running, with two Turns stored and the third one lost."""
    game_id = _create_running(seeded)
    board = chess.Board(START)
    for ply, san in enumerate(["f3", "e5"], start=1):
        white = ply % 2 == 1
        fen = board.fen()
        move = board.push_san(san)
        seeded.games.add_turn(
            game_id,
            TurnRecord(
                ply=ply,
                color="white" if white else "black",
                agent_id=(seeded.white if white else seeded.black).id,
                fen_before=fen,
                turn_message="your move",
                outcome=TurnOutcome.MOVE,
                move_uci=move.uci(),
                move_san=san,
            ),
        )
    return game_id


def test_a_game_left_running_is_aborted_with_an_orphaned_event(seeded: Seeded) -> None:
    game_id = _running_game_after_f3_e5(seeded)

    swept = asyncio.run(seeded.worker(FakeModelClient()).sweep())

    assert swept == [game_id]
    game = seeded.games.load_game(game_id)
    assert game is not None
    assert (game.status, game.result, game.termination) == ("aborted", None, None)
    assert game.finished_at is not None
    assert game.pgn is not None
    assert "f3 e5" in game.pgn
    assert game.pgn.rstrip().endswith("*")
    # The Turn that was under way is stored as aborted and carries the event.
    assert [t.outcome for t in game.turns] == ["move", "move", "aborted"]
    interrupted = game.turns[2]
    assert (interrupted.ply, interrupted.color, interrupted.agent_id) == (
        3,
        "white",
        seeded.white.id,
    )
    [event] = interrupted.infrastructure_events
    assert event.kind == "orphaned"
    assert "worker started" in event.message


def test_the_sweep_leaves_queued_finished_and_aborted_games_alone(seeded: Seeded) -> None:
    queued = seeded.queue()
    finished = _create_running(seeded)
    seeded.games.finish_game(
        finished,
        GameOutcome(result="1/2-1/2", termination=Termination.STALEMATE, winner=None),
        forfeit_reason=None,
        pgn="1/2-1/2",
        finished_at=now(),
    )
    aborted = _create_running(seeded)
    seeded.games.abort_game(aborted, pgn="*", finished_at=now())
    orphan = _create_running(seeded)

    swept = asyncio.run(seeded.worker(FakeModelClient()).sweep())

    assert swept == [orphan]
    assert seeded.status_of(queued) == "queued"
    assert seeded.status_of(finished) == "finished"
    assert seeded.status_of(aborted) == "aborted"
    for untouched in (queued, finished, aborted):
        game = seeded.games.load_game(untouched)
        assert game is not None
        assert game.turns == []


def test_sweeping_twice_changes_nothing_the_second_time(seeded: Seeded) -> None:
    game_id = _running_game_after_f3_e5(seeded)
    worker = seeded.worker(FakeModelClient())

    first = asyncio.run(worker.sweep())
    before = seeded.games.load_game(game_id)
    second = asyncio.run(worker.sweep())
    after = seeded.games.load_game(game_id)

    assert (first, second) == ([game_id], [])
    assert before is not None
    assert after is not None
    assert (before.finished_at, len(before.turns)) == (after.finished_at, len(after.turns))
    assert len(after.turns[2].infrastructure_events) == 1


def test_a_game_with_no_turns_yet_gets_the_event_on_its_first_turn(seeded: Seeded) -> None:
    game_id = _create_running(seeded)

    asyncio.run(seeded.worker(FakeModelClient()).sweep())

    game = seeded.games.load_game(game_id)
    assert game is not None
    [turn] = game.turns
    assert (turn.ply, turn.color, turn.fen_before, turn.outcome) == (1, "white", START, "aborted")
    assert [e.kind for e in turn.infrastructure_events] == ["orphaned"]


def test_a_last_turn_that_was_stored_but_never_closed_keeps_its_own_events(
    seeded: Seeded,
) -> None:
    """The process died between ``add_turn`` of an aborted Turn and ``abort_game``."""
    game_id = _running_game_after_f3_e5(seeded)
    seeded.games.add_turn(
        game_id,
        TurnRecord(
            ply=3,
            color="white",
            agent_id=seeded.white.id,
            fen_before=START,
            turn_message="",
            outcome=TurnOutcome.ABORTED,
            infrastructure_events=[InfrastructureEvent(kind="internal_error", message="boom")],
        ),
    )

    assert asyncio.run(seeded.worker(FakeModelClient()).sweep()) == [game_id]

    game = seeded.games.load_game(game_id)
    assert game is not None
    assert (game.status, len(game.turns)) == ("aborted", 3)
    assert [e.kind for e in game.turns[2].infrastructure_events] == ["internal_error", "orphaned"]


def test_each_swept_game_is_logged_with_its_id(
    seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    game_id = _running_game_after_f3_e5(seeded)

    with caplog.at_level(logging.INFO):
        asyncio.run(seeded.worker(FakeModelClient()).sweep())

    assert [r for r in caplog.records if str(game_id) in r.getMessage()]


def test_the_worker_sweeps_before_it_claims_and_still_plays_queued_games(seeded: Seeded) -> None:
    orphan = _running_game_after_f3_e5(seeded)
    queued = seeded.queue()

    async def stop_when_idle(_: float) -> None:
        raise asyncio.CancelledError  # only reached once the queue is empty

    worker = GameWorker(
        seeded.games,
        model_client=FakeModelClient(submit_move(m) for m in FOOLS_MATE),
        tool_server=McpToolServer(),
        now=now,
        poll_interval_seconds=1.0,
        sleep=stop_when_idle,
    )

    with pytest.raises(asyncio.CancelledError):
        asyncio.run(worker.run_forever())

    assert (seeded.status_of(orphan), seeded.status_of(queued)) == ("aborted", "finished")


def test_a_failing_sweep_does_not_stop_the_worker(database: Database, seeded: Seeded) -> None:
    queued = seeded.queue()

    class SweepFails(SqlGameRepository):
        def running_games(self) -> list[RunningGame]:
            raise ConnectionError("database went away")

    async def stop_when_idle(_: float) -> None:
        raise asyncio.CancelledError

    worker = GameWorker(
        SweepFails(database),
        model_client=FakeModelClient(submit_move(m) for m in FOOLS_MATE),
        tool_server=McpToolServer(),
        now=now,
        sleep=stop_when_idle,
    )

    with pytest.raises(asyncio.CancelledError):
        asyncio.run(worker.run_forever())

    assert seeded.status_of(queued) == "finished"


# --- a Game closed by the sweep while another worker still plays it (rollout overlap, #68) -------


def _swept_game(seeded: Seeded) -> UUID:
    game_id = _running_game_after_f3_e5(seeded)
    assert sweep_orphaned_games(seeded.games, now) == [game_id]
    return game_id


def test_an_aborted_game_accepts_no_further_turn_and_no_result(seeded: Seeded) -> None:
    game_id = _swept_game(seeded)
    before = seeded.games.load_game(game_id)
    assert before is not None
    late_turn = TurnRecord(
        ply=4,
        color="black",
        agent_id=seeded.black.id,
        fen_before=START,
        turn_message="",
        outcome=TurnOutcome.ABORTED,
    )

    with pytest.raises(GameNoLongerRunning):
        seeded.games.add_turn(game_id, late_turn)
    with pytest.raises(GameNoLongerRunning):
        seeded.games.finish_game(
            game_id,
            GameOutcome(result="0-1", termination=Termination.CHECKMATE, winner=chess.BLACK),
            forfeit_reason=None,
            pgn="0-1",
            finished_at=now(),
        )
    with pytest.raises(GameNoLongerRunning):
        seeded.games.abort_game(game_id, pgn="*", finished_at=now())

    after = seeded.games.load_game(game_id)
    assert after is not None
    assert (after.status, after.result, after.pgn, after.finished_at) == (
        "aborted",
        None,
        before.pgn,
        before.finished_at,
    )
    assert len(after.turns) == len(before.turns) == 3


def test_a_game_swept_while_it_is_played_stays_aborted_and_the_worker_goes_on(
    seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    swept_during_play = seeded.queue()
    next_game = seeded.queue()

    def sweep_then_move(_: ModelRequest) -> Reply:
        # What a new revision's worker does while this (old) worker is mid-call.
        sweep_orphaned_games(seeded.games, now)
        return submit_move("f3")

    model = FakeModelClient([sweep_then_move, *(submit_move(m) for m in FOOLS_MATE)])
    worker = seeded.worker(model)

    async def two_games() -> None:
        await worker.run_once()
        await worker.run_once()

    with caplog.at_level(logging.INFO):
        asyncio.run(two_games())

    game = seeded.games.load_game(swept_during_play)
    assert game is not None
    assert (game.status, game.result) == ("aborted", None)
    [turn] = game.turns  # only the Turn the sweep stored; nothing after it
    assert [e.kind for e in turn.infrastructure_events] == ["orphaned"]
    assert seeded.status_of(next_game) == "finished"
    stopping = [r for r in caplog.records if "stopping" in r.getMessage()]
    assert [(r.levelno, str(swept_during_play) in r.getMessage()) for r in stopping] == [
        (logging.WARNING, True)
    ]
    assert not [r for r in caplog.records if r.levelno >= logging.ERROR]


def test_a_game_swept_while_it_is_played_is_not_reported_as_over(
    seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    swept_during_play = seeded.queue()

    def sweep_then_move(_: ModelRequest) -> Reply:
        sweep_orphaned_games(seeded.games, now)
        return submit_move("f3")

    worker = seeded.worker(FakeModelClient([sweep_then_move]))

    with caplog.at_level(logging.INFO):
        asyncio.run(worker.run_once())

    messages = [r.getMessage() for r in caplog.records if str(swept_during_play) in r.getMessage()]
    assert f"Game {swept_during_play} was closed by another worker (swept); stopping" in messages
    assert f"Game {swept_during_play} is over" not in messages
