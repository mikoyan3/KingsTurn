"""The Infrastructure event kinds pin the strings that are stored and served (ticket #96, spec #93).

The kinds have no migration: the database and the JSON API hold these exact strings, so a rename
of a member value would silently split old and new Games. This test makes such a change fail.
"""

from kingsturn.domain.turns import InfrastructureEventKind


def test_the_infrastructure_event_kinds_are_exactly_the_stored_strings() -> None:
    assert {kind.name: kind.value for kind in InfrastructureEventKind} == {
        "PROVIDER_UNAVAILABLE": "provider_unavailable",
        "REQUEST_REJECTED": "request_rejected",
        "NOT_CONFIGURED": "not_configured",
        "TRANSIENT_FAILURE": "transient_failure",
        "INTERNAL_ERROR": "internal_error",
        "ORPHANED": "orphaned",
    }
