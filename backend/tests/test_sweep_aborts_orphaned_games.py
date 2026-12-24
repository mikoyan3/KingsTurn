"""The stale-Game sweep (#68) on a Game whose outcome was still open: it is aborted.

Also what that abort does to a worker that is still playing the Game. Games the rules had already
decided are in ``test_sweep_finishes_decided_games.py``.
"""

import asyncio
import logging
from dataclasses import replace
from decimal import Decimal
from uuid import UUID

import chess
import pytest

from fakes import FakeModelClient, Reply, submit_move
from game_seats import START
from kingsturn.application.game_lifecycle import GameLifecycle
from kingsturn.application.ports.games import GameNoLongerRunning
from kingsturn.application.ports.model_client import ModelRequest
from kingsturn.domain.chess_rules import GameOutcome, GameResult, IllegalMoveKind, Termination
from kingsturn.domain.games import AbortedEnding, DecidedEnding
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
from known_games import FOOLS_MATE, fen_after
from seeded_worker import (
    Seeded,
    Ticks,
    create_running,
    running_game_after_f3_e5,
    running_game_after_moves,
)


@pytest.fixture
def now() -> Ticks:
    """A fresh clock for each test."""
    return Ticks()


@pytest.fixture
def seeded(now: Ticks) -> Seeded:
    return Seeded(now)


def _sweep_log_records(caplog: pytest.LogCaptureFixture, game_id: UUID) -> list[logging.LogRecord]:
    return [r for r in caplog.records if str(game_id) in r.getMessage()]


def test_a_game_left_running_is_aborted_with_an_orphaned_event(seeded: Seeded) -> None:
    game_id = running_game_after_f3_e5(seeded)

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
    finished = create_running(seeded)
    seeded.games.close_game(
        finished,
        DecidedEnding(
            GameOutcome(result=GameResult.DRAW, termination=Termination.STALEMATE, winner=None)
        ),
        pgn="1/2-1/2",
        finished_at=seeded.now(),
    )
    aborted = create_running(seeded)
    seeded.games.close_game(aborted, AbortedEnding(), pgn="*", finished_at=seeded.now())
    orphan = create_running(seeded)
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
    game_id = running_game_after_f3_e5(seeded)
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
    game_id = create_running(seeded)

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
    game_id = running_game_after_f3_e5(seeded)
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


def test_a_game_whose_last_stored_move_does_not_end_it_is_still_aborted(seeded: Seeded) -> None:
    """White's Move g4 does not end the Game, so the sweep aborts it as before (#119)."""
    game_id = running_game_after_moves(seeded, FOOLS_MATE[:3])

    assert asyncio.run(seeded.worker(FakeModelClient()).sweep()) == [game_id]

    game = seeded.games.read_game(game_id)
    assert game is not None
    assert (game.status, game.result, game.termination) == ("aborted", None, None)
    assert game.pgn is not None
    assert game.pgn.rstrip().endswith("*")
    assert [t.outcome for t in game.turns] == ["move", "move", "move", "aborted"]
    [event] = game.turns[3].infrastructure_events
    assert (event.kind, game.turns[3].color) == ("orphaned", "black")


def test_each_swept_game_is_logged_with_its_id(
    seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    game_id = running_game_after_f3_e5(seeded)

    with caplog.at_level(logging.INFO):
        asyncio.run(seeded.worker(FakeModelClient()).sweep())

    assert _sweep_log_records(caplog, game_id)


def test_an_aborted_orphan_is_logged_as_a_warning_saying_orphaned_and_aborted(
    seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    game_id = running_game_after_f3_e5(seeded)

    with caplog.at_level(logging.INFO):
        asyncio.run(seeded.worker(FakeModelClient()).sweep())

    [record] = _sweep_log_records(caplog, game_id)
    message = record.getMessage().lower()
    assert record.levelno == logging.WARNING
    assert "orphaned" in message
    assert "aborted" in message


# --- the Turn under way when the worker died (#131) ----------------------------------------------


def _turn_under_way(seeded: Seeded) -> TurnRecord:
    """White's third Turn as the Agent loop had saved it when the worker died (#131): one priced
    model call after a retried failure, and an Illegal move attempt."""
    return TurnRecord(
        ply=3,
        color="white",
        agent_id=seeded.white.id,
        fen_before=fen_after("f2f3", "e7e5"),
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
    )


def test_an_orphan_keeps_the_calls_its_turn_under_way_had_made(seeded: Seeded) -> None:
    game_id = running_game_after_f3_e5(seeded)
    seeded.games.save_turn_in_progress(game_id, _turn_under_way(seeded))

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
    game_id = running_game_after_f3_e5(seeded)
    accepted = replace(
        _turn_under_way(seeded), outcome=TurnOutcome.MOVE, move_uci="g2g4", move_san="g4"
    )
    seeded.games.save_turn_in_progress(game_id, accepted)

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
    game_id = running_game_after_f3_e5(seeded)
    forfeited = replace(
        _turn_under_way(seeded),
        outcome=TurnOutcome.FORFEIT,
        forfeit_reason=ForfeitReason.ILLEGAL_MOVE_LIMIT,
    )
    seeded.games.save_turn_in_progress(game_id, forfeited)

    asyncio.run(seeded.worker(FakeModelClient()).sweep())

    game = seeded.games.read_game(game_id)
    assert game is not None
    assert (game.status, game.result, game.forfeit_reason) == ("aborted", None, None)
    interrupted = game.turns[2]
    assert (interrupted.outcome, interrupted.forfeit_reason) == ("aborted", None)


# --- a Game closed by the sweep while another worker still plays it (rollout overlap, #68) -------


def _swept_game(seeded: Seeded) -> UUID:
    game_id = running_game_after_f3_e5(seeded)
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
