"""The Game statuses pin the strings that are stored and served (ticket #102, spec #92).

The statuses have no migration: the database and the JSON API hold these exact strings, so a rename
of a member value would silently split old and new Games. This test makes such a change fail.
"""

from kingsturn.domain.games import GameStatus


def test_the_game_statuses_are_exactly_the_stored_strings() -> None:
    assert {status.name: status.value for status in GameStatus} == {
        "QUEUED": "queued",
        "RUNNING": "running",
        "FINISHED": "finished",
        "ABORTED": "aborted",
    }
