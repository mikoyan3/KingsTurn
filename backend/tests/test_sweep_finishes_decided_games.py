"""The stale-Game sweep on a Game the rules had already decided: it is finished, not aborted.

A Forfeit (#100) or a Move that ended the Game (#119) was stored, and the process died before it
closed the Game.
"""

import asyncio
import logging
from uuid import UUID

import pytest

from fakes import FakeModelClient, submit_move
from in_memory_games import InMemoryGameRepository
from kingsturn.application.game_lifecycle import GameLifecycle
from kingsturn.application.game_read_model import GameReadModel
from kingsturn.application.ports.games import RunningGame
from kingsturn.domain.turns import ForfeitReason, TurnOutcome, TurnRecord
from known_games import FOOLS_MATE, fen_after
from seeded_worker import (
    Seeded,
    Ticks,
    create_running,
    running_game_after_f3_e5,
    running_game_after_moves,
)


def stored_forfeit_after_f3_e5(seeded: Seeded) -> UUID:
    """A Game left running after a stored Forfeit by White at ply 3 (#100)."""
    game_id = running_game_after_f3_e5(seeded)
    seeded.games.add_turn(
        game_id,
        TurnRecord(
            ply=3,
            color="white",
            agent_id=seeded.white.id,
            fen_before=fen_after("f2f3", "e7e5"),
            turn_message="your move",
            outcome=TurnOutcome.FORFEIT,
            forfeit_reason=ForfeitReason.MODEL_CALL_LIMIT,
        ),
    )
    return game_id


def ending_of(game: GameReadModel) -> tuple[str | None, ...]:
    """What closing a Game stored, apart from when it was closed."""
    return (game.status, game.result, game.termination, game.forfeit_reason, game.pgn)


def _sweep_log_records(caplog: pytest.LogCaptureFixture, game_id: UUID) -> list[logging.LogRecord]:
    return [r for r in caplog.records if str(game_id) in r.getMessage()]


def _crashed_with_the_turns_of(seeded: Seeded, played: UUID) -> UUID:
    """A Game left running with the Turns ``played`` stored: the process died before closing it."""
    [stored] = [game for game in seeded.games.all_games() if game.id == played]
    crashed = create_running(seeded)
    for turn in stored.turns:
        seeded.games.add_turn(crashed, turn)
    return crashed


# --- a Forfeit stored before its Game was closed (#100) ------------------------------------------


def test_a_game_whose_last_turn_was_a_forfeit_is_finished_as_a_loss_for_the_forfeiter(
    seeded: Seeded,
) -> None:
    """The process died after storing White's Forfeit Turn and before finishing the Game (#100).

    The rules had already decided the Game (ADR-0010), so the sweep finishes it as a loss for
    White, with the Forfeit's reason and PGN, and adds no ``orphaned`` event to the Forfeit Turn.
    """
    game_id = stored_forfeit_after_f3_e5(seeded)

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

    crashed = _crashed_with_the_turns_of(seeded, played)

    assert asyncio.run(seeded.worker(FakeModelClient()).sweep()) == [crashed]
    swept = seeded.games.read_game(crashed)
    assert swept is not None
    assert ending_of(swept) == ending_of(normal)


def test_sweeping_a_forfeit_twice_changes_nothing_the_second_time(seeded: Seeded) -> None:
    game_id = stored_forfeit_after_f3_e5(seeded)
    worker = seeded.worker(FakeModelClient())

    first = asyncio.run(worker.sweep())
    before = seeded.games.read_game(game_id)
    second = asyncio.run(worker.sweep())
    after = seeded.games.read_game(game_id)

    assert (first, second) == ([game_id], [])
    assert before is not None
    assert after is not None
    assert (ending_of(after), after.finished_at) == (ending_of(before), before.finished_at)


def test_a_forfeit_finished_by_the_sweep_is_logged_as_info_naming_the_forfeit(
    seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    game_id = stored_forfeit_after_f3_e5(seeded)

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


# --- a Move that ended the Game, stored before the Game was closed (#119) ------------------------


def test_a_game_whose_last_stored_move_mates_is_finished_by_the_rules(seeded: Seeded) -> None:
    """The process died after storing Black's mating Move and before closing the Game (#119).

    The rules had already decided the Game, so the sweep finishes it as a win for Black, with the
    PGN the runner writes for a checkmate, and adds no ``orphaned`` event to any Turn.
    """
    game_id = running_game_after_moves(seeded, FOOLS_MATE)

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


# A position in which White's only legal Move, Qc7, leaves Black (Ka8) with no legal move and not
# in check: a stalemate by the rules. White to move; the Black king is on a8.
STALEMATE_BY_QC7 = "k7/8/1K6/8/8/8/8/2Q5 w - - 0 1"


def test_a_game_whose_last_stored_move_stalemates_is_finished_as_a_draw(seeded: Seeded) -> None:
    game_id = running_game_after_moves(seeded, ["Qc7"], start_fen=STALEMATE_BY_QC7)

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

    crashed = _crashed_with_the_turns_of(seeded, played)

    assert asyncio.run(seeded.worker(FakeModelClient()).sweep()) == [crashed]
    swept = seeded.games.read_game(crashed)
    assert swept is not None
    assert ending_of(swept) == ending_of(normal)
    assert [t.outcome for t in swept.turns] == [t.outcome for t in normal.turns]


def test_sweeping_a_game_ended_by_its_last_move_twice_changes_nothing(seeded: Seeded) -> None:
    game_id = running_game_after_moves(seeded, FOOLS_MATE)
    worker = seeded.worker(FakeModelClient())

    first = asyncio.run(worker.sweep())
    before = seeded.games.read_game(game_id)
    second = asyncio.run(worker.sweep())
    after = seeded.games.read_game(game_id)

    assert (first, second) == ([game_id], [])
    assert before is not None
    assert after is not None
    assert (ending_of(after), after.finished_at) == (ending_of(before), before.finished_at)
    assert [t.outcome for t in after.turns] == ["move"] * 4


def test_a_mate_finished_by_the_sweep_is_logged_as_info_naming_the_checkmate(
    seeded: Seeded, caplog: pytest.LogCaptureFixture
) -> None:
    game_id = running_game_after_moves(seeded, FOOLS_MATE)

    with caplog.at_level(logging.INFO):
        asyncio.run(seeded.worker(FakeModelClient()).sweep())

    [record] = _sweep_log_records(caplog, game_id)
    message = record.getMessage().lower()
    assert record.levelno == logging.INFO
    assert "finished" in message
    assert "from its stored turns" in message
    assert "checkmate" in message
    assert "orphaned" not in message


# --- another sweep gets there first --------------------------------------------------------------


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
    game_id = stored_forfeit_after_f3_e5(seeded)
    games.racing = True

    assert asyncio.run(seeded.worker(FakeModelClient()).sweep()) == []

    [first] = games.closed_by_other_sweep
    after = seeded.games.read_game(game_id)
    assert after is not None
    assert (ending_of(after), after.finished_at) == (ending_of(first), first.finished_at)
    assert (after.status, after.result, after.termination) == ("finished", "0-1", "forfeit")
    assert [t.outcome for t in after.turns] == ["move", "move", "forfeit"]


def test_a_game_ended_by_its_last_move_closed_by_another_sweep_is_not_closed_again(
    now: Ticks,
) -> None:
    """The same race as for a Forfeit (#100), for a Game whose last Move mated (#119)."""
    games = ClosedMeanwhile(now)
    seeded = Seeded(now, games)
    game_id = running_game_after_moves(seeded, FOOLS_MATE)
    games.racing = True

    assert asyncio.run(seeded.worker(FakeModelClient()).sweep()) == []

    [first] = games.closed_by_other_sweep
    after = seeded.games.read_game(game_id)
    assert after is not None
    assert (ending_of(after), after.finished_at) == (ending_of(first), first.finished_at)
    assert (after.status, after.result) == ("finished", "0-1")
    assert [t.outcome for t in after.turns] == ["move"] * 4
