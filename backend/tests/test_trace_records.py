"""The typed builders of trace records for the tests (``trace_records.py``, #162)."""

from trace_records import read_back, tool_call_record

from kingsturn.application.game_read_model import ToolCallReadModel
from kingsturn.domain.chess_rules import IllegalMoveKind
from kingsturn.domain.turns import ToolCallRecord, ToolCallValidity


def test_a_tool_call_record_is_a_valid_call_of_its_own_model_call_unless_told_otherwise() -> None:
    assert tool_call_record(3, arguments='{"move": "f3"}', result="Move accepted: f3.") == (
        ToolCallRecord(
            sequence=3,
            model_call_sequence=3,
            call_id="call_3",
            name="submit_move",
            arguments='{"move": "f3"}',
            result="Move accepted: f3.",
            validity=ToolCallValidity.VALID,
        )
    )


def test_a_tool_call_is_read_back_with_every_field_as_recorded_and_no_nul_replaced() -> None:
    record = tool_call_record(
        1,
        model_call_sequence=2,
        arguments='{"move": "e5"}',
        result="Illegal move",
        validity=ToolCallValidity.ILLEGAL_MOVE,
        illegal_move_kind=IllegalMoveKind.PIECE_CANNOT_MOVE_THERE,
    )

    assert read_back(record) == ToolCallReadModel(
        sequence=1,
        model_call_sequence=2,
        call_id="call_1",
        name="submit_move",
        arguments='{"move": "e5"}',
        result="Illegal move",
        validity=ToolCallValidity.ILLEGAL_MOVE,
        nul_replaced=False,
        illegal_move_kind=IllegalMoveKind.PIECE_CANNOT_MOVE_THERE,
        notation_mismatch=None,
    )
