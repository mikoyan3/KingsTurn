"""The background worker (#66) and the stale-Game sweep (#68): play one at a time, stop cleanly.

The worker tests drive ``GameWorker`` directly with the fake Model, the real in-process tool server
and the in-memory Game repository (#97), so nothing here needs a database, sleeps or races. The
queue's claim order and the port's refusals are in ``test_game_repository_contract.py``; the
PostgreSQL-only guarantees are in ``test_game_repository_postgres.py``.
"""

import asyncio
import logging
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any
from uuid import UUID

import chess
import pytest

from fakes import FakeModelClient, FakeReferee, Reply, submit_move
from game_seats import START, in_memory_seats, queue_one
from in_memory_games import InMemoryGameRepository
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.application.game_evaluation import GameEvaluator
from kingsturn.application.game_lifecycle import GameLifecycle
from kingsturn.application.game_read_model import GameReadModel
from kingsturn.application.game_worker import GameWorker
from kingsturn.application.ports.games import (
    ExperimentReadModel,
    GameNoLongerRunning,
    RunningGame,
)
from kingsturn.application.ports.model_client import ModelRequest, ModelResponse
from kingsturn.application.spending_guard import SpendingGuard
from kingsturn.domain.chess_rules import GameOutcome, GameResult, IllegalMoveKind, Termination
from kingsturn.domain.games import AbortedEnding, DecidedEnding, GameSeats
from kingsturn.domain.referee import REFEREE_SETTINGS_V1, RefereeSettings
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
from kingsturn.observability import bound_request_id
from test_game_evaluation import FOOLS_MATE_LINES

FOOLS_MATE = ["f3", "e5", "g4", "Qh4#"]


class Ticks:
    """A fake clock: each reading is a second after the last, so Games queued in order sort so."""

    def __init__(self) -> None:
        self._readings = 0

    def __call__(self) -> datetime:
        self._readings += 1
        return datetime(2026, 12, 7, tzinfo=UTC) + timedelta(seconds=self._readings)


class Seeded:
    """The v1 Experiment and its two Agents, with a way to queue Games between them.

    ``now`` is the test's own clock, shared by everything the test builds from this object, so a
    test's timestamps never depend on which tests ran before it (#160).
    """

    def __init__(self, now: Ticks, games: InMemoryGameRepository | None = None) -> None:
        seats = in_memory_seats()
        self.experiment_id = seats.experiment_id
        self.white = seats.white
        self.black = seats.black
        self.games = games or InMemoryGameRepository()
        self.now = now

    def queue(self, start_fen: str = START) -> UUID:
        return queue_one(
            self.games,
            experiment_id=self.experiment_id,
            white=self.white,
            black=self.black,
            start_fen=start_fen,
            queued_at=self.now(),
        )

    def worker(
        self,
        model: FakeModelClient,
        referee: Any = None,
        referee_settings: RefereeSettings = REFEREE_SETTINGS_V1,
    ) -> GameWorker:
        evaluator = (
            None
            if referee is None
            else GameEvaluator(self.games, self.games, referee, now=self.now)
        )
        return GameWorker(
            self.games,
            model_client=model,
            tool_server=McpToolServer(),
            now=self.now,
            request_context=bound_request_id,
            poll_interval_seconds=0.0,
            evaluator=evaluator,
            queue=self.games,
            referee_settings=referee_settings,
        )

    def status_of(self, game_id: UUID) -> str:
        game = self.games.read_game(game_id)
        assert game is not None
        return game.status


@pytest.fixture
def now() -> Ticks:
    """A fresh clock for each test."""
    return Ticks()


@pytest.fixture
def seeded(now: Ticks) -> Seeded:
    return Seeded(now)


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
        game = seeded.games.read_game(game_id)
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


class StopsTheQueueOnItsFirstCall:
    """A Model that presses "Stop after current Game" while it answers its first call."""

    def __init__(self, games: InMemoryGameRepository, model: FakeModelClient) -> None:
        self._games = games
        self._model = model

    async def complete(self, request: ModelRequest) -> ModelResponse:
        if not self._model.requests:
            self._games.stop_after_current()
        return await self._model.complete(request)


def test_stop_after_current_finishes_the_running_game_and_leaves_the_rest_queued(
    seeded: Seeded,
) -> None:
    first, second = seeded.queue(), seeded.queue()
    model = FakeModelClient(submit_move(m) for m in FOOLS_MATE * 2)
    worker = seeded.worker(StopsTheQueueOnItsFirstCall(seeded.games, model))  # type: ignore[arg-type]

    async def drain() -> list[UUID | None]:
        return [await worker.run_once() for _ in range(2)]

    assert asyncio.run(drain()) == [first, None]
    assert (seeded.status_of(first), seeded.status_of(second)) == ("finished", "queued")

    seeded.games.resume()
    assert asyncio.run(worker.run_once()) == second


class OneExperiment:
    """A ``ConfigurationRepository`` holding the v1 Experiment, with the Spending cap given."""

    def __init__(self, seeded: Seeded, cap: str) -> None:
        self._experiment = ExperimentReadModel(
            seeded.experiment_id,
            "v1",
            (seeded.white, seeded.black),
            spending_cap_usd=Decimal(cap),
        )

    def get_experiment(self, experiment_id: UUID) -> ExperimentReadModel | None:
        return self._experiment if experiment_id == self._experiment.id else None


class QueuedRightAfterTheCheck:
    """The Game queue, where a Game is queued just after the guard looked and found none."""

    def __init__(self, seeded: Seeded) -> None:
        self._seeded = seeded
        self.queued: UUID | None = None

    def __getattr__(self, name: str) -> Any:
        return getattr(self._seeded.games, name)

    def next_queued(self) -> GameSeats | None:
        seats = self._seeded.games.next_queued()
        if self.queued is None:
            self.queued = self._seeded.queue()
        return seats


def test_a_game_queued_after_the_spending_check_is_not_claimed_unchecked(seeded: Seeded) -> None:
    queue = QueuedRightAfterTheCheck(seeded)
    guard = SpendingGuard(
        queue,
        OneExperiment(seeded, cap="4.00"),  # type: ignore[arg-type]  # a partial fake of the port
        global_cap_usd=Decimal(60),
    )
    worker = GameWorker(
        seeded.games,
        model_client=FakeModelClient(),
        tool_server=McpToolServer(),
        now=seeded.now,
        poll_interval_seconds=0.0,
        queue=seeded.games,
        spending_guard=guard,
    )

    first, second = asyncio.run(worker.run_once()), asyncio.run(worker.run_once())

    # The guard saw no Game, so the worker claimed none; then it saw the Game, over its $4 cap.
    assert (first, second) == (None, None)
    assert queue.queued is not None
    assert seeded.status_of(queue.queued) == "queued"


def test_every_model_call_of_a_game_carries_its_seed(seeded: Seeded) -> None:
    [game_id] = seeded.games.queue_games(
        [GameSeats(seeded.experiment_id, seeded.white, seeded.black, START, seed=4242)],
        queued_at=seeded.now(),
    )
    model = FakeModelClient(submit_move(m) for m in FOOLS_MATE)

    assert asyncio.run(seeded.worker(model).run_once()) == game_id
    assert [request.seed for request in model.requests] == [4242] * len(FOOLS_MATE)


class StorageFailsOnce(InMemoryGameRepository):
    """Fails to store the first Turn it is given."""

    failed = False

    def add_turn(self, game_id: UUID, turn: TurnRecord) -> None:
        if not self.failed:
            self.failed = True
            raise ConnectionError("database went away")
        super().add_turn(game_id, turn)


def test_a_game_that_fails_does_not_stop_the_worker(
    caplog: pytest.LogCaptureFixture, now: Ticks
) -> None:
    seeded = Seeded(now, StorageFailsOnce())
    broken, fine = seeded.queue(), seeded.queue()

    async def stop_when_idle(_: float) -> None:
        raise asyncio.CancelledError  # only reached once the queue is empty

    worker = GameWorker(
        seeded.games,
        model_client=FakeModelClient(submit_move(m) for m in ["e4", *FOOLS_MATE]),  # e4: lost
        tool_server=McpToolServer(),
        now=seeded.now,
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

    game = seeded.games.read_game(game_id)
    assert game is not None
    assert (game.status, game.finished_at) == ("running", None)


# --- the Referee (#125) -------------------------------------------------------------------------


class BrokenReferee:
    """A Referee whose Engine fails on every search."""

    engine = "Broken 0"

    async def analyse(self, board: chess.Board, settings: RefereeSettings) -> Any:
        raise RuntimeError("the engine process died")


def test_a_finished_game_is_evaluated_with_the_workers_referee_settings(seeded: Seeded) -> None:
    game_id = seeded.queue()
    referee = FakeReferee(FOOLS_MATE_LINES)
    settings = RefereeSettings(nodes=5_000, hash_mb=16)

    asyncio.run(
        seeded.worker(
            FakeModelClient(submit_move(m) for m in FOOLS_MATE), referee, settings
        ).run_once()
    )

    [evaluation] = seeded.games.evaluations(game_id)
    assert evaluation.settings == settings
    assert len(evaluation.moves) == 4


def test_a_failing_referee_leaves_the_game_finished_and_the_worker_going(
    seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    first, second = seeded.queue(), seeded.queue()
    worker = seeded.worker(FakeModelClient(submit_move(m) for m in FOOLS_MATE * 2), BrokenReferee())

    async def drain() -> list[UUID | None]:
        return [await worker.run_once() for _ in range(2)]

    with caplog.at_level(logging.ERROR, logger="kingsturn"):
        assert asyncio.run(drain()) == [first, second]

    assert seeded.status_of(first) == "finished"
    assert seeded.games.evaluations(first) == []
    assert any(
        f"Game {first} could not be evaluated" in record.getMessage() for record in caplog.records
    )


# --- the stale-Game sweep (#68) -----------------------------------------------------------------


def _create_running(seeded: Seeded, start_fen: str = START) -> UUID:
    """A Game a worker has claimed (ADR-0019): queued, then claimed. The claim takes the oldest
    queued Game, so no other Game may be waiting when this is called."""
    game_id = seeded.queue(start_fen)
    claimed = seeded.games.claim_next_queued(claimed_at=seeded.now())
    assert claimed is not None
    assert claimed.game_id == game_id
    return game_id


def _running_game_after_moves(seeded: Seeded, sans: list[str], start_fen: str = START) -> UUID:
    """A Game a dead process left running, with one Move Turn stored per SAN move, in order."""
    game_id = _create_running(seeded, start_fen)
    board = chess.Board(start_fen)
    for ply, san in enumerate(sans, start=1):
        white = board.turn == chess.WHITE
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


def _running_game_after_f3_e5(seeded: Seeded) -> UUID:
    """A Game a dead process left running, with two Turns stored and the third one lost."""
    return _running_game_after_moves(seeded, ["f3", "e5"])


def test_a_game_left_running_is_aborted_with_an_orphaned_event(seeded: Seeded) -> None:
    game_id = _running_game_after_f3_e5(seeded)

    swept = asyncio.run(seeded.worker(FakeModelClient()).sweep())

    assert swept == [game_id]
    game = seeded.games.read_game(game_id)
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
    finished = _create_running(seeded)
    seeded.games.close_game(
        finished,
        DecidedEnding(
            GameOutcome(result=GameResult.DRAW, termination=Termination.STALEMATE, winner=None)
        ),
        pgn="1/2-1/2",
        finished_at=seeded.now(),
    )
    aborted = _create_running(seeded)
    seeded.games.close_game(aborted, AbortedEnding(), pgn="*", finished_at=seeded.now())
    orphan = _create_running(seeded)
    queued = seeded.queue()  # queued last: the claims above must not take it

    swept = asyncio.run(seeded.worker(FakeModelClient()).sweep())

    assert swept == [orphan]
    assert seeded.status_of(queued) == "queued"
    assert seeded.status_of(finished) == "finished"
    assert seeded.status_of(aborted) == "aborted"
    for untouched in (queued, finished, aborted):
        game = seeded.games.read_game(untouched)
        assert game is not None
        assert game.turns == ()


def test_sweeping_twice_changes_nothing_the_second_time(seeded: Seeded) -> None:
    game_id = _running_game_after_f3_e5(seeded)
    worker = seeded.worker(FakeModelClient())

    first = asyncio.run(worker.sweep())
    before = seeded.games.read_game(game_id)
    second = asyncio.run(worker.sweep())
    after = seeded.games.read_game(game_id)

    assert (first, second) == ([game_id], [])
    assert before is not None
    assert after is not None
    assert (before.finished_at, len(before.turns)) == (after.finished_at, len(after.turns))
    assert len(after.turns[2].infrastructure_events) == 1


def test_a_game_with_no_turns_yet_gets_the_event_on_its_first_turn(seeded: Seeded) -> None:
    game_id = _create_running(seeded)

    asyncio.run(seeded.worker(FakeModelClient()).sweep())

    game = seeded.games.read_game(game_id)
    assert game is not None
    [turn] = game.turns
    assert (turn.ply, turn.color, turn.fen_before, turn.outcome) == (1, "white", START, "aborted")
    assert [e.kind for e in turn.infrastructure_events] == ["orphaned"]


def test_a_last_turn_that_was_stored_but_never_closed_keeps_its_own_events(
    seeded: Seeded,
) -> None:
    """The process died between ``add_turn`` of an aborted Turn and ``close_game``."""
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
            infrastructure_events=[
                InfrastructureEvent(kind=InfrastructureEventKind.INTERNAL_ERROR, message="boom")
            ],
        ),
    )

    assert asyncio.run(seeded.worker(FakeModelClient()).sweep()) == [game_id]

    game = seeded.games.read_game(game_id)
    assert game is not None
    assert (game.status, len(game.turns)) == ("aborted", 3)
    assert [e.kind for e in game.turns[2].infrastructure_events] == ["internal_error", "orphaned"]


def test_a_game_whose_last_turn_was_a_forfeit_is_finished_as_a_loss_for_the_forfeiter(
    seeded: Seeded,
) -> None:
    """The process died after storing White's Forfeit Turn and before finishing the Game (#100).

    The rules had already decided the Game (ADR-0010), so the sweep finishes it as a loss for
    White, with the Forfeit's reason and PGN, and adds no ``orphaned`` event to the Forfeit Turn.
    """
    game_id = _running_game_after_f3_e5(seeded)
    after_e5 = chess.Board(START)
    after_e5.push_san("f3")
    after_e5.push_san("e5")
    seeded.games.add_turn(
        game_id,
        TurnRecord(
            ply=3,
            color="white",
            agent_id=seeded.white.id,
            fen_before=after_e5.fen(),
            turn_message="your move",
            outcome=TurnOutcome.FORFEIT,
            forfeit_reason=ForfeitReason.MODEL_CALL_LIMIT,
        ),
    )

    assert asyncio.run(seeded.worker(FakeModelClient()).sweep()) == [game_id]

    game = seeded.games.read_game(game_id)
    assert game is not None
    assert (game.status, game.result, game.termination, game.forfeit_reason) == (
        "finished",
        "0-1",
        "forfeit",
        "model_call_limit",
    )
    assert game.finished_at is not None
    assert game.pgn is not None
    assert "f3 e5" in game.pgn
    assert 'KingsTurnTermination "forfeit"' in game.pgn
    assert game.pgn.rstrip().endswith("0-1")
    assert [t.outcome for t in game.turns] == ["move", "move", "forfeit"]
    assert [e for t in game.turns for e in t.infrastructure_events] == []


def test_a_swept_forfeit_stores_what_a_normally_finished_forfeit_stores(seeded: Seeded) -> None:
    """The same stored Turns, closed by the runner or by the sweep, give the same Game (#100)."""
    played = seeded.queue()
    no_queen_reaches_h9 = "Qh9"  # White's queen on d1 cannot reach h9: three illegal attempts
    model = FakeModelClient(
        [
            submit_move("f3"),
            submit_move("e5"),
            submit_move(no_queen_reaches_h9),
            submit_move(no_queen_reaches_h9),
            submit_move(no_queen_reaches_h9),
        ]
    )
    asyncio.run(seeded.worker(model).run_once())
    normal = seeded.games.read_game(played)
    assert normal is not None
    assert (normal.status, normal.termination) == ("finished", "forfeit")

    crashed = _create_running(seeded)  # the same Turns, but the process died before closing
    for turn in normal.turns:
        # The in-memory store keeps a read-model Turn as is and reads back only the shared fields.
        seeded.games.add_turn(crashed, turn)  # type: ignore[arg-type]

    assert asyncio.run(seeded.worker(FakeModelClient()).sweep()) == [crashed]
    swept = seeded.games.read_game(crashed)
    assert swept is not None
    closing = ("status", "result", "termination", "forfeit_reason", "pgn")
    assert [getattr(swept, f) for f in closing] == [getattr(normal, f) for f in closing]


def _stored_forfeit_after_f3_e5(seeded: Seeded) -> UUID:
    """A Game left running after a stored Forfeit by White at ply 3 (#100)."""
    game_id = _running_game_after_f3_e5(seeded)
    after_e5 = chess.Board(START)
    after_e5.push_san("f3")
    after_e5.push_san("e5")
    seeded.games.add_turn(
        game_id,
        TurnRecord(
            ply=3,
            color="white",
            agent_id=seeded.white.id,
            fen_before=after_e5.fen(),
            turn_message="your move",
            outcome=TurnOutcome.FORFEIT,
            forfeit_reason=ForfeitReason.MODEL_CALL_LIMIT,
        ),
    )
    return game_id


class ClosedMeanwhile(InMemoryGameRepository):
    """Another sweep closes the Game right after the first sweep has read it as running (#100)."""

    racing = False
    closed_by_other_sweep: list[GameReadModel]

    def __init__(self, now: Ticks) -> None:
        super().__init__()
        self.now = now  # the test's clock, which the other sweep reads too

    def running_games(self) -> list[RunningGame]:
        snapshot = super().running_games()
        if self.racing:
            self.racing = False
            [game_id] = [g.game_id for g in snapshot]
            assert GameLifecycle(self, self.now).sweep_orphaned() == [game_id]
            closed = self.read_game(game_id)
            assert closed is not None
            self.closed_by_other_sweep = [closed]
        return snapshot


def test_a_forfeit_closed_by_another_sweep_after_the_read_is_not_closed_again(now: Ticks) -> None:
    """The Game is finished between ``running_games`` and ``close_game`` (#100).

    The sweep reads a snapshot in which the Game is running; another sweep closes it before this
    sweep's ``close_game``, which is refused with ``GameNoLongerRunning``. That refusal counts as
    already closed: this sweep returns nothing and the Game keeps what the other sweep stored.
    """
    games = ClosedMeanwhile(now)
    seeded = Seeded(now, games)
    game_id = _stored_forfeit_after_f3_e5(seeded)
    games.racing = True

    assert asyncio.run(seeded.worker(FakeModelClient()).sweep()) == []

    [first] = games.closed_by_other_sweep
    after = seeded.games.read_game(game_id)
    assert after is not None
    closing = ("status", "result", "termination", "forfeit_reason", "pgn", "finished_at")
    assert [getattr(after, f) for f in closing] == [getattr(first, f) for f in closing]
    assert (after.status, after.result, after.termination) == ("finished", "0-1", "forfeit")
    assert [t.outcome for t in after.turns] == ["move", "move", "forfeit"]


def test_a_game_ended_by_its_last_move_closed_by_another_sweep_is_not_closed_again(
    now: Ticks,
) -> None:
    """The same race as for a Forfeit (#100), for a Game whose last Move mated (#119)."""
    games = ClosedMeanwhile(now)
    seeded = Seeded(now, games)
    game_id = _running_game_after_moves(seeded, FOOLS_MATE)
    games.racing = True

    assert asyncio.run(seeded.worker(FakeModelClient()).sweep()) == []

    [first] = games.closed_by_other_sweep
    after = seeded.games.read_game(game_id)
    assert after is not None
    closing = ("status", "result", "termination", "pgn", "finished_at")
    assert [getattr(after, f) for f in closing] == [getattr(first, f) for f in closing]
    assert (after.status, after.result) == ("finished", "0-1")
    assert [t.outcome for t in after.turns] == ["move"] * 4


def test_sweeping_a_forfeit_twice_changes_nothing_the_second_time(seeded: Seeded) -> None:
    game_id = _stored_forfeit_after_f3_e5(seeded)
    worker = seeded.worker(FakeModelClient())

    first = asyncio.run(worker.sweep())
    before = seeded.games.read_game(game_id)
    second = asyncio.run(worker.sweep())
    after = seeded.games.read_game(game_id)

    assert (first, second) == ([game_id], [])
    assert before is not None
    assert after is not None
    closing = ("status", "result", "termination", "forfeit_reason", "pgn", "finished_at")
    assert [getattr(after, f) for f in closing] == [getattr(before, f) for f in closing]


def test_each_swept_game_is_logged_with_its_id(
    seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    game_id = _running_game_after_f3_e5(seeded)

    with caplog.at_level(logging.INFO):
        asyncio.run(seeded.worker(FakeModelClient()).sweep())

    assert [r for r in caplog.records if str(game_id) in r.getMessage()]


def _sweep_log_records(caplog: pytest.LogCaptureFixture, game_id: UUID) -> list[logging.LogRecord]:
    return [r for r in caplog.records if str(game_id) in r.getMessage()]


def test_an_aborted_orphan_is_logged_as_a_warning_saying_orphaned_and_aborted(
    seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    game_id = _running_game_after_f3_e5(seeded)

    with caplog.at_level(logging.INFO):
        asyncio.run(seeded.worker(FakeModelClient()).sweep())

    [record] = _sweep_log_records(caplog, game_id)
    message = record.getMessage().lower()
    assert record.levelno == logging.WARNING
    assert "orphaned" in message
    assert "aborted" in message


def test_a_forfeit_finished_by_the_sweep_is_logged_as_info_naming_the_forfeit(
    seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    game_id = _stored_forfeit_after_f3_e5(seeded)

    with caplog.at_level(logging.INFO):
        asyncio.run(seeded.worker(FakeModelClient()).sweep())

    [record] = _sweep_log_records(caplog, game_id)
    message = record.getMessage().lower()
    assert record.levelno == logging.INFO
    assert "finished" in message
    assert "from its stored turns" in message
    assert "forfeit" in message
    assert "model_call_limit" in message
    assert "orphaned" not in message


def test_a_mate_finished_by_the_sweep_is_logged_as_info_naming_the_checkmate(
    seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    game_id = _running_game_after_moves(seeded, FOOLS_MATE)

    with caplog.at_level(logging.INFO):
        asyncio.run(seeded.worker(FakeModelClient()).sweep())

    [record] = _sweep_log_records(caplog, game_id)
    message = record.getMessage().lower()
    assert record.levelno == logging.INFO
    assert "finished" in message
    assert "from its stored turns" in message
    assert "checkmate" in message
    assert "orphaned" not in message


def test_the_worker_sweeps_before_it_claims_and_still_plays_queued_games(seeded: Seeded) -> None:
    orphan = _running_game_after_f3_e5(seeded)
    queued = seeded.queue()

    async def stop_when_idle(_: float) -> None:
        raise asyncio.CancelledError  # only reached once the queue is empty

    worker = GameWorker(
        seeded.games,
        model_client=FakeModelClient(submit_move(m) for m in FOOLS_MATE),
        tool_server=McpToolServer(),
        now=seeded.now,
        poll_interval_seconds=1.0,
        sleep=stop_when_idle,
    )

    with pytest.raises(asyncio.CancelledError):
        asyncio.run(worker.run_forever())

    assert (seeded.status_of(orphan), seeded.status_of(queued)) == ("aborted", "finished")


def test_a_failing_sweep_does_not_stop_the_worker(now: Ticks) -> None:
    class SweepFails(InMemoryGameRepository):
        def running_games(self) -> list[RunningGame]:
            raise ConnectionError("database went away")

    async def stop_when_idle(_: float) -> None:
        raise asyncio.CancelledError

    seeded = Seeded(now, SweepFails())
    queued = seeded.queue()
    worker = GameWorker(
        seeded.games,
        model_client=FakeModelClient(submit_move(m) for m in FOOLS_MATE),
        tool_server=McpToolServer(),
        now=seeded.now,
        sleep=stop_when_idle,
    )

    with pytest.raises(asyncio.CancelledError):
        asyncio.run(worker.run_forever())

    assert seeded.status_of(queued) == "finished"


def test_a_game_whose_last_stored_move_mates_is_finished_by_the_rules(seeded: Seeded) -> None:
    """The process died after storing Black's mating Move and before closing the Game (#119).

    The rules had already decided the Game, so the sweep finishes it as a win for Black, with the
    PGN the runner writes for a checkmate, and adds no ``orphaned`` event to any Turn.
    """
    game_id = _running_game_after_moves(seeded, FOOLS_MATE)

    assert asyncio.run(seeded.worker(FakeModelClient()).sweep()) == [game_id]

    game = seeded.games.read_game(game_id)
    assert game is not None
    assert (game.status, game.result, game.termination, game.forfeit_reason) == (
        "finished",
        "0-1",
        "checkmate",
        None,
    )
    assert game.finished_at is not None
    assert game.pgn is not None
    assert '[Result "0-1"]' in game.pgn
    assert '[KingsTurnTermination "checkmate"]' in game.pgn
    assert game.pgn.rstrip().endswith("1. f3 e5 2. g4 Qh4# 0-1")
    assert [t.outcome for t in game.turns] == ["move"] * 4
    assert [e for t in game.turns for e in t.infrastructure_events] == []


def test_a_game_the_sweep_finishes_is_evaluated_and_an_aborted_one_is_not(
    seeded: Seeded,
) -> None:
    mated = _running_game_after_moves(seeded, FOOLS_MATE)
    unfinished = _running_game_after_moves(seeded, ["e4"])
    worker = seeded.worker(FakeModelClient(), FakeReferee(FOOLS_MATE_LINES))

    asyncio.run(worker.sweep())

    [evaluation] = seeded.games.evaluations(mated)
    assert len(evaluation.moves) == 4
    assert seeded.status_of(unfinished) == "aborted"
    assert seeded.games.evaluations(unfinished) == []


# A position in which White's only legal Move, Qc7, leaves Black (Ka8) with no legal move and not
# in check: a stalemate by the rules. White to move; the Black king is on a8.
STALEMATE_BY_QC7 = "k7/8/1K6/8/8/8/8/2Q5 w - - 0 1"


def test_a_game_whose_last_stored_move_stalemates_is_finished_as_a_draw(seeded: Seeded) -> None:
    game_id = _running_game_after_moves(seeded, ["Qc7"], start_fen=STALEMATE_BY_QC7)

    assert asyncio.run(seeded.worker(FakeModelClient()).sweep()) == [game_id]

    game = seeded.games.read_game(game_id)
    assert game is not None
    assert (game.status, game.result, game.termination, game.forfeit_reason) == (
        "finished",
        "1/2-1/2",
        "stalemate",
        None,
    )
    assert game.pgn is not None
    assert '[KingsTurnTermination "stalemate"]' in game.pgn
    assert game.pgn.rstrip().endswith("1. Qc7 1/2-1/2")
    assert [t.outcome for t in game.turns] == ["move"]
    assert [e for t in game.turns for e in t.infrastructure_events] == []


def test_a_swept_mate_stores_what_a_normally_finished_mate_stores(seeded: Seeded) -> None:
    """The same stored Turns, closed by the runner or by the sweep, give the same Game (#119)."""
    played = seeded.queue()
    model = FakeModelClient(submit_move(m) for m in FOOLS_MATE)
    asyncio.run(seeded.worker(model).run_once())
    normal = seeded.games.read_game(played)
    assert normal is not None
    assert (normal.status, normal.termination) == ("finished", "checkmate")

    crashed = _create_running(seeded)  # the same Turns, but the process died before closing
    for turn in normal.turns:
        # The in-memory store keeps a read-model Turn as is and reads back only the shared fields.
        seeded.games.add_turn(crashed, turn)  # type: ignore[arg-type]

    assert asyncio.run(seeded.worker(FakeModelClient()).sweep()) == [crashed]
    swept = seeded.games.read_game(crashed)
    assert swept is not None
    closing = ("status", "result", "termination", "forfeit_reason", "pgn")
    assert [getattr(swept, f) for f in closing] == [getattr(normal, f) for f in closing]
    assert [t.outcome for t in swept.turns] == [t.outcome for t in normal.turns]


def test_a_game_whose_last_stored_move_does_not_end_it_is_still_aborted(seeded: Seeded) -> None:
    """White's Move g4 does not end the Game, so the sweep aborts it as before (#119)."""
    game_id = _running_game_after_moves(seeded, FOOLS_MATE[:3])

    assert asyncio.run(seeded.worker(FakeModelClient()).sweep()) == [game_id]

    game = seeded.games.read_game(game_id)
    assert game is not None
    assert (game.status, game.result, game.termination) == ("aborted", None, None)
    assert game.pgn is not None
    assert game.pgn.rstrip().endswith("*")
    assert [t.outcome for t in game.turns] == ["move", "move", "move", "aborted"]
    [event] = game.turns[3].infrastructure_events
    assert (event.kind, game.turns[3].color) == ("orphaned", "black")


def test_sweeping_a_game_ended_by_its_last_move_twice_changes_nothing(seeded: Seeded) -> None:
    game_id = _running_game_after_moves(seeded, FOOLS_MATE)
    worker = seeded.worker(FakeModelClient())

    first = asyncio.run(worker.sweep())
    before = seeded.games.read_game(game_id)
    second = asyncio.run(worker.sweep())
    after = seeded.games.read_game(game_id)

    assert (first, second) == ([game_id], [])
    assert before is not None
    assert after is not None
    closing = ("status", "result", "termination", "forfeit_reason", "pgn", "finished_at")
    assert [getattr(after, f) for f in closing] == [getattr(before, f) for f in closing]
    assert [t.outcome for t in after.turns] == ["move"] * 4


# --- a Game closed by the sweep while another worker still plays it (rollout overlap, #68) -------


def _swept_game(seeded: Seeded) -> UUID:
    game_id = _running_game_after_f3_e5(seeded)
    assert GameLifecycle(seeded.games, seeded.now).sweep_orphaned() == [game_id]
    return game_id


def test_an_aborted_game_accepts_no_further_turn_and_no_result(seeded: Seeded) -> None:
    game_id = _swept_game(seeded)
    before = seeded.games.read_game(game_id)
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
        seeded.games.close_game(
            game_id,
            DecidedEnding(
                GameOutcome(
                    result=GameResult.BLACK_WON,
                    termination=Termination.CHECKMATE,
                    winner=chess.BLACK,
                )
            ),
            pgn="0-1",
            finished_at=seeded.now(),
        )
    with pytest.raises(GameNoLongerRunning):
        seeded.games.close_game(game_id, AbortedEnding(), pgn="*", finished_at=seeded.now())

    after = seeded.games.read_game(game_id)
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
        GameLifecycle(seeded.games, seeded.now).sweep_orphaned()
        return submit_move("f3")

    model = FakeModelClient([sweep_then_move, *(submit_move(m) for m in FOOLS_MATE)])
    worker = seeded.worker(model)

    async def two_games() -> None:
        await worker.run_once()
        await worker.run_once()

    with caplog.at_level(logging.INFO):
        asyncio.run(two_games())

    game = seeded.games.read_game(swept_during_play)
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
        GameLifecycle(seeded.games, seeded.now).sweep_orphaned()
        return submit_move("f3")

    worker = seeded.worker(FakeModelClient([sweep_then_move]))

    with caplog.at_level(logging.INFO):
        asyncio.run(worker.run_once())

    messages = [r.getMessage() for r in caplog.records if str(swept_during_play) in r.getMessage()]
    assert f"Game {swept_during_play} was closed by another worker (swept); stopping" in messages
    assert f"Game {swept_during_play} is over" not in messages


def _turn_under_way(seeded: Seeded, game_id: UUID, **fields: Any) -> TurnRecord:
    """White's third Turn as the Agent loop had saved it when the worker died (#131): one priced
    model call after a retried failure, and an Illegal move attempt."""
    board = chess.Board(START)
    for san in ["f3", "e5"]:
        board.push_san(san)
    turn = TurnRecord(
        ply=3,
        color="white",
        agent_id=seeded.white.id,
        fen_before=board.fen(),
        turn_message="your move, ply 3",
        model_calls=[
            ModelCallRecord(
                sequence=1,
                raw_request='{"messages": []}',
                raw_response='{"choices": []}',
                input_tokens=120,
                output_tokens=30,
                reasoning_tokens=10,
                latency_ms=900,
                retries=1,
                finish_reason="tool_calls",
                cost_usd=Decimal("0.000123"),
                price_table_version="v1",
            )
        ],
        tool_calls=[
            ToolCallRecord(
                sequence=1,
                model_call_sequence=1,
                call_id="call_1",
                name="submit_move",
                arguments='{"move": "Ke3"}',
                result="Illegal move: the king cannot move there.",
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
                latency_ms=3,
            )
        ],
        **fields,
    )
    seeded.games.save_turn_in_progress(game_id, turn)
    return turn


def test_an_orphan_keeps_the_calls_its_turn_under_way_had_made(seeded: Seeded) -> None:
    game_id = _running_game_after_f3_e5(seeded)
    _turn_under_way(seeded, game_id)

    asyncio.run(seeded.worker(FakeModelClient()).sweep())

    game = seeded.games.read_game(game_id)
    assert game is not None
    assert (game.status, game.turn_in_progress) == ("aborted", None)
    interrupted = game.turns[2]
    assert (interrupted.ply, interrupted.outcome, interrupted.turn_message) == (
        3,
        "aborted",
        "your move, ply 3",
    )
    assert [(c.sequence, c.cost_usd) for c in interrupted.model_calls] == [(1, Decimal("0.000123"))]
    assert [(c.name, c.validity) for c in interrupted.tool_calls] == [
        ("submit_move", "illegal_move")
    ]
    assert [e.kind for e in interrupted.infrastructure_events] == ["transient_failure", "orphaned"]
    assert interrupted.cost_usd == Decimal("0.000123")
    assert game.cost_usd == Decimal("0.000123")


def test_an_orphan_whose_turn_had_its_move_accepted_is_still_aborted_without_the_move(
    seeded: Seeded,
) -> None:
    # The worker died between accepting the move and storing the Turn: a Turn that was never
    # stored never counts as played (#131).
    game_id = _running_game_after_f3_e5(seeded)
    _turn_under_way(seeded, game_id, outcome=TurnOutcome.MOVE, move_uci="g2g4", move_san="g4")

    asyncio.run(seeded.worker(FakeModelClient()).sweep())

    game = seeded.games.read_game(game_id)
    assert game is not None
    assert game.status == "aborted"
    interrupted = game.turns[2]
    assert (interrupted.outcome, interrupted.move_uci, interrupted.move_san) == (
        "aborted",
        None,
        None,
    )
    assert [c.cost_usd for c in interrupted.model_calls] == [Decimal("0.000123")]
    assert interrupted.infrastructure_events[-1].kind == "orphaned"
    assert game.pgn is not None
    assert "g4" not in game.pgn


def test_an_orphan_whose_turn_had_reached_a_forfeit_is_aborted_without_its_reason(
    seeded: Seeded,
) -> None:
    game_id = _running_game_after_f3_e5(seeded)
    _turn_under_way(
        seeded,
        game_id,
        outcome=TurnOutcome.FORFEIT,
        forfeit_reason=ForfeitReason.ILLEGAL_MOVE_LIMIT,
    )

    asyncio.run(seeded.worker(FakeModelClient()).sweep())

    game = seeded.games.read_game(game_id)
    assert game is not None
    assert (game.status, game.result, game.forfeit_reason) == ("aborted", None, None)
    interrupted = game.turns[2]
    assert (interrupted.outcome, interrupted.forfeit_reason) == ("aborted", None)
