"""The Game read model guarantees only the PostgreSQL adapter gives (#105).

PostgreSQL text rejects NUL, so every text field is stored with NUL replaced by the visible symbol
and flagged on its row (ADR-0017). Rows recorded before a field existed read that field empty.
The shared read tests are in ``test_game_repository_contract.py``.
"""

from decimal import Decimal
from uuid import UUID

import chess
import pytest
from sqlalchemy import text

from clocks import now
from game_seats import postgres_seats, queue_one
from kingsturn.adapters.persistence import seed
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import SqlGameRepository
from kingsturn.application.game_lifecycle import GameLifecycle
from kingsturn.application.game_read_model import TurnReadModel
from kingsturn.domain.chess_rules import IllegalMoveKind
from kingsturn.domain.turns import (
    InfrastructureEvent,
    InfrastructureEventKind,
    ModelCallRecord,
    ToolCallRecord,
    ToolCallValidity,
    TurnOutcome,
    TurnRecord,
)

NUL = "\x00"
SYMBOL = "␀"  # what a NUL is stored as (ADR-0017)


def running_game(database: Database) -> tuple[SqlGameRepository, UUID]:
    """A Game stored as running (queued, then claimed), and the repository that holds it."""
    seats = postgres_seats(database)
    games = SqlGameRepository(database)
    game_id = queue_one(
        games,
        experiment_id=seats.experiment_id,
        white=seats.white,
        black=seats.black,
        start_fen=chess.STARTING_FEN,
        queued_at=now(),
    )
    claimed = games.claim_next_queued(claimed_at=now())
    assert claimed is not None
    assert claimed.game_id == game_id
    return games, game_id


def read_one_turn(database: Database, turn: TurnRecord) -> TurnReadModel:
    """Store ``turn`` in a running Game and read that Turn back."""
    games, game_id = running_game(database)
    games.add_turn(game_id, turn)
    game = games.read_game(game_id)
    assert game is not None
    [read] = game.turns
    return read


def turn_with(
    *,
    model_calls: list[ModelCallRecord] | None = None,
    tool_calls: list[ToolCallRecord] | None = None,
    events: list[InfrastructureEvent] | None = None,
) -> TurnRecord:
    return TurnRecord(
        ply=1,
        color="white",
        agent_id=seed.AGENT_IDS["gpt-4.1-mini"],
        fen_before=chess.STARTING_FEN,
        turn_message="your move",
        outcome=TurnOutcome.MOVE,
        move_uci="f2f3",
        move_san="f3",
        model_calls=model_calls or [],
        tool_calls=tool_calls or [],
        infrastructure_events=events or [],
    )


def model_call(
    sequence: int,
    *,
    raw_request: str = "request",
    raw_response: str = "response",
    finish_reason: str = "stop",
) -> ModelCallRecord:
    return ModelCallRecord(
        sequence=sequence,
        raw_request=raw_request,
        raw_response=raw_response,
        input_tokens=1,
        output_tokens=1,
        reasoning_tokens=0,
        latency_ms=1,
        retries=0,
        finish_reason=finish_reason,
    )


def tool_call(
    sequence: int,
    *,
    call_id: str = "call_1",
    name: str = "submit_move",
    arguments: str = '{"move": "f3"}',
    result: str = "Move accepted: f3.",
) -> ToolCallRecord:
    return ToolCallRecord(
        sequence=sequence,
        model_call_sequence=1,
        call_id=call_id,
        name=name,
        arguments=arguments,
        result=result,
        validity=ToolCallValidity.VALID,
        notation_mismatch=False,
    )


def event(
    *,
    message: str = "HTTP 429: rate limited",
    raw_request: str | None = None,
    raw_response: str | None = None,
) -> InfrastructureEvent:
    return InfrastructureEvent(
        kind=InfrastructureEventKind.TRANSIENT_FAILURE,
        message=message,
        raw_request=raw_request,
        raw_response=raw_response,
    )


# --- NUL replacement, per text field (ADR-0017) --------------------------------------------------


@pytest.mark.parametrize("field", ["raw_request", "raw_response", "finish_reason"])
def test_a_nul_in_a_model_call_text_field_reads_as_the_symbol_and_flags_its_row(
    database: Database, field: str
) -> None:
    dirty = model_call(1, **{field: f"a{NUL}b"})
    clean = model_call(2)

    turn = read_one_turn(database, turn_with(model_calls=[dirty, clean]))

    dirty_read, clean_read = turn.model_calls
    assert getattr(dirty_read, field) == f"a{SYMBOL}b"
    assert dirty_read.nul_replaced is True
    assert getattr(clean_read, field) == getattr(clean, field)
    assert clean_read.nul_replaced is False


@pytest.mark.parametrize("field", ["call_id", "name", "arguments", "result"])
def test_a_nul_in_a_tool_call_text_field_reads_as_the_symbol_and_flags_its_row(
    database: Database, field: str
) -> None:
    dirty = tool_call(1, **{field: f"a{NUL}b"})
    clean = tool_call(2, call_id="call_2")

    turn = read_one_turn(database, turn_with(tool_calls=[dirty, clean]))

    dirty_read, clean_read = turn.tool_calls
    assert getattr(dirty_read, field) == f"a{SYMBOL}b"
    assert dirty_read.nul_replaced is True
    assert clean_read.call_id == "call_2"
    assert clean_read.nul_replaced is False


@pytest.mark.parametrize("field", ["message", "raw_request", "raw_response"])
def test_a_nul_in_an_infrastructure_event_text_field_reads_as_the_symbol_and_flags_its_row(
    database: Database, field: str
) -> None:
    dirty = event(**{field: f"a{NUL}b"})
    clean = event(message="clean")

    turn = read_one_turn(database, turn_with(events=[dirty, clean]))

    dirty_read, clean_read = turn.infrastructure_events
    assert getattr(dirty_read, field) == f"a{SYMBOL}b"
    assert dirty_read.nul_replaced is True
    assert clean_read.message == "clean"
    assert clean_read.nul_replaced is False


def test_a_nul_the_sender_escaped_as_text_is_kept_and_not_flagged(database: Database) -> None:
    """JSON writes a NUL as the six characters backslash-u-0000: nothing is replaced (ADR-0017)."""
    escaped = '{"move": "e4\\u0000"}'

    turn = read_one_turn(database, turn_with(model_calls=[model_call(1, raw_request=escaped)]))

    [call] = turn.model_calls
    assert call.raw_request == escaped
    assert call.nul_replaced is False


# --- rows recorded before a field existed (migrations 0004 to 0006) ------------------------------


def test_rows_recorded_before_a_field_existed_read_that_field_empty(database: Database) -> None:
    games, game_id = running_game(database)
    games.add_turn(
        game_id,
        turn_with(
            model_calls=[
                ModelCallRecord(
                    sequence=1,
                    raw_request="request",
                    raw_response="response",
                    input_tokens=100,
                    output_tokens=20,
                    reasoning_tokens=0,
                    latency_ms=1,
                    retries=0,
                    finish_reason="stop",
                    cost_usd=Decimal("0.000072"),
                    price_table_version="v1",
                )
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
                    model_call_sequence=1,
                    call_id="call_2",
                    name="submit_move",
                    arguments='{"move": "Qxh4#"}',
                    result="Move accepted: Qh4#.",
                    validity=ToolCallValidity.VALID,
                    notation_mismatch=True,
                ),
            ],
        ),
    )
    # The columns as the migrations left them for rows recorded before these fields existed.
    with database.engine.begin() as connection:
        connection.execute(
            text("UPDATE model_calls SET cost_usd = NULL, price_table_version = NULL")
        )
        connection.execute(
            text("UPDATE tool_calls SET illegal_move_kind = NULL, notation_mismatch = NULL")
        )

    game = games.read_game(game_id)

    assert game is not None
    [turn] = game.turns
    [call] = turn.model_calls
    assert (call.cost_usd, call.price_table_version) == (None, None)
    assert turn.cost_usd is None
    assert game.cost_usd is None
    assert game.price_table_versions == []
    assert [(c.illegal_move_kind, c.notation_mismatch) for c in turn.tool_calls] == [
        (None, None),
        (None, None),
    ]


def test_a_model_call_stored_before_the_words_were_served_has_its_words(
    database: Database,
) -> None:
    """The Model's words have no column (#210): a model call row as any earlier version wrote it,
    with only its raw response, reads back with its reply and reasoning text."""
    games, game_id = running_game(database)
    games.add_turn(game_id, turn_with(model_calls=[model_call(1)]))
    stored = (
        '{"choices": [{"message": {"content": "I play f3.", '
        '"reasoning_content": "A quiet move."}}]}'
    )
    with database.engine.begin() as connection:
        connection.execute(text("UPDATE model_calls SET raw_response = :raw"), {"raw": stored})

    game = games.read_game(game_id)

    assert game is not None
    [call] = game.turns[0].model_calls
    assert (call.reply_text, call.reasoning_text) == ("I play f3.", "A quiet move.")


@pytest.mark.parametrize("field", ["call_id", "name", "arguments", "result"])
def test_a_nul_in_a_tool_call_in_progress_reads_as_the_symbol_and_flags_it(
    database: Database, field: str
) -> None:
    games, game_id = running_game(database)
    dirty = tool_call(1, **{field: f"a{NUL}b"})
    clean = tool_call(2, call_id="call_2")

    games.save_turn_in_progress(game_id, turn_with(tool_calls=[dirty, clean]))

    game = games.read_game(game_id)
    assert game is not None
    assert game.turn_in_progress is not None
    dirty_read, clean_read = game.turn_in_progress.tool_calls
    assert getattr(dirty_read, field) == f"a{SYMBOL}b"
    assert dirty_read.nul_replaced is True
    assert clean_read.call_id == "call_2"
    assert clean_read.nul_replaced is False


def test_a_nul_in_a_turn_the_sweep_stores_reads_as_the_symbol_and_flags_its_row(
    database: Database,
) -> None:
    # The snapshot keeps the real NUL (#131); storing the interrupted Turn replaces and flags it.
    games, game_id = running_game(database)
    in_progress = turn_with(
        model_calls=[model_call(1, raw_response=f"a{NUL}b")],
        tool_calls=[tool_call(1, arguments=f"a{NUL}b")],
    )
    in_progress.outcome = None
    games.save_turn_in_progress(game_id, in_progress)

    GameLifecycle(games, now).sweep_orphaned()

    game = games.read_game(game_id)
    assert game is not None
    [turn] = game.turns
    [call] = turn.model_calls
    [tool] = turn.tool_calls
    assert (call.raw_response, call.nul_replaced) == (f"a{SYMBOL}b", True)
    assert (tool.arguments, tool.nul_replaced) == (f"a{SYMBOL}b", True)


def test_a_turn_in_progress_saved_without_its_full_record_is_swept_as_an_empty_turn(
    database: Database,
) -> None:
    # A row written by the #123 release has no ``turn_record``: the sweep falls back to an empty
    # interrupted Turn, as before #131.
    games, game_id = running_game(database)
    games.save_turn_in_progress(game_id, turn_with(model_calls=[model_call(1)]))
    with database.engine.begin() as connection:
        connection.execute(text("UPDATE turns_in_progress SET turn_record = NULL"))

    [running] = games.running_games()
    GameLifecycle(games, now).sweep_orphaned()

    assert running.turn_in_progress is None
    game = games.read_game(game_id)
    assert game is not None
    [turn] = game.turns
    assert (turn.outcome, turn.model_calls) == ("aborted", ())
    assert [e.kind for e in turn.infrastructure_events] == ["orphaned"]


def test_an_unreadable_turn_in_progress_record_is_swept_as_an_empty_turn(
    database: Database,
) -> None:
    # One bad record (corrupt, or written before a record field was renamed) must not stop the
    # sweep from closing its Game, or any other.
    games, game_id = running_game(database)
    games.save_turn_in_progress(game_id, turn_with(model_calls=[model_call(1)]))
    with database.engine.begin() as connection:
        connection.execute(text("""UPDATE turns_in_progress SET turn_record = '{"ply": 1}'"""))

    swept = GameLifecycle(games, now).sweep_orphaned()

    assert swept == [game_id]
    game = games.read_game(game_id)
    assert game is not None
    [turn] = game.turns
    assert (turn.outcome, turn.model_calls) == ("aborted", ())
