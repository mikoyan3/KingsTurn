"""Typed builders of the trace records the tests store and read back (#162).

A test names only the fields its case is about; the rest take the defaults of an ordinary call.
"""

from dataclasses import asdict

from kingsturn.application.game_read_model import ToolCallReadModel
from kingsturn.domain.chess_rules import IllegalMoveKind
from kingsturn.domain.turns import ToolCallRecord, ToolCallValidity

SUBMIT_MOVE = "submit_move"


def tool_call_record(
    sequence: int,
    *,
    model_call_sequence: int | None = None,
    name: str = SUBMIT_MOVE,
    arguments: str = '{"move": "e4"}',
    result: str = "Move accepted: e4.",
    validity: ToolCallValidity = ToolCallValidity.VALID,
    illegal_move_kind: IllegalMoveKind | None = None,
    notation_mismatch: bool | None = None,
) -> ToolCallRecord:
    """The ``sequence``-th tool call of a Turn, with the id ``call_<sequence>``.

    Unless told otherwise it is the only call of the model call with the same number, and valid.
    """
    return ToolCallRecord(
        sequence=sequence,
        model_call_sequence=sequence if model_call_sequence is None else model_call_sequence,
        call_id=f"call_{sequence}",
        name=name,
        arguments=arguments,
        result=result,
        validity=validity,
        illegal_move_kind=illegal_move_kind,
        notation_mismatch=notation_mismatch,
    )


def read_back(record: ToolCallRecord) -> ToolCallReadModel:
    """How a stored tool call with no NUL characters must read back: every field as recorded."""
    return ToolCallReadModel(**asdict(record), nul_replaced=False)
