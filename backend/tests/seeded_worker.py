"""The v1 Experiment on the in-memory Game repository, with its clock and Game worker: test support
for the worker and sweep tests, and the Games a dead process left running."""

import asyncio
from datetime import UTC, datetime, timedelta
from uuid import UUID

import chess

from game_seats import START, in_memory_seats, queue_one
from in_memory_games import InMemoryGameRepository
from kingsturn.adapters.mcp.server import McpToolServer
from kingsturn.application.game_evaluation import GameEvaluator
from kingsturn.application.game_read_model import GameReadModel
from kingsturn.application.game_worker import GameWorker
from kingsturn.application.ports.model_client import ModelClient
from kingsturn.application.ports.referee import Referee
from kingsturn.domain.referee import REFEREE_SETTINGS_V1, RefereeSettings
from kingsturn.domain.turns import ForfeitReason, TurnOutcome, TurnRecord
from kingsturn.observability import bound_request_id
from known_games import fen_after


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
        model: ModelClient,
        referee: Referee | None = None,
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


def create_running(seeded: Seeded, start_fen: str = START) -> UUID:
    """A Game a worker has claimed (ADR-0019): queued, then claimed. The claim takes the oldest
    queued Game, so no other Game may be waiting when this is called."""
    game_id = seeded.queue(start_fen)
    claimed = seeded.games.claim_next_queued(claimed_at=seeded.now())
    assert claimed is not None
    assert claimed.game_id == game_id
    return game_id


def running_game_after_moves(seeded: Seeded, sans: list[str], start_fen: str = START) -> UUID:
    """A Game a dead process left running, with one Move Turn stored per SAN move, in order."""
    game_id = create_running(seeded, start_fen)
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


def running_game_after_f3_e5(seeded: Seeded) -> UUID:
    """A Game a dead process left running, with two Turns stored and the third one lost."""
    return running_game_after_moves(seeded, ["f3", "e5"])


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


async def cancel_when_idle(_: float) -> None:
    """A worker's ``sleep`` that ends ``run_forever``: reached only once nothing is queued."""
    raise asyncio.CancelledError


def ending_of(game: GameReadModel) -> tuple[str | None, ...]:
    """What closing a Game stored, apart from when it was closed."""
    return (game.status, game.result, game.termination, game.forfeit_reason, game.pgn)
