"""The API docs describe the Illegal move kind from the domain enumeration (#106).

The served OpenAPI text is pinned to the wording the hand-written description had, so the generated
list is checked against it; a new kind of the enumeration then shows up here as a deliberate change.
"""

from fastapi import FastAPI

from kingsturn.composition import AppDependencies
from kingsturn.config import Settings
from kingsturn.main import create_app

EXPECTED_DESCRIPTION = (
    "Why the move was rejected, when ``validity`` is ``illegal_move``: one of ``already_played`` "
    "(names a move already played in this Game; takes precedence), ``no_own_piece``, "
    "``piece_cannot_move_there``, ``path_blocked``, ``leaves_king_in_check``, ``ambiguous`` or "
    "``unreadable``. ``null`` for accepted moves, other tools, and calls recorded before this "
    "field existed."
)


def openapi_tool_call_property(app: FastAPI, name: str) -> dict[str, object]:
    schema = app.openapi()["components"]["schemas"]["ToolCallResponse"]
    properties: dict[str, dict[str, object]] = schema["properties"]
    return properties[name]


def test_the_illegal_move_kind_description_lists_the_enumeration_values() -> None:
    app = create_app(Settings(), AppDependencies())

    description = openapi_tool_call_property(app, "illegal_move_kind")["description"]

    assert description == EXPECTED_DESCRIPTION
