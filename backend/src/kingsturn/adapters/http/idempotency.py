"""The ``Idempotency-Key`` request header of the routes that queue Games (#166, ADR-0031)."""

from typing import Annotated

from fastapi import Header

MAX_IDEMPOTENCY_KEY_LENGTH = 255
"""The longest key stored; a UUID, which the web app sends, is 36 characters."""

IdempotencyKeyHeader = Annotated[
    str | None,
    Header(
        alias="Idempotency-Key",
        min_length=1,
        max_length=MAX_IDEMPOTENCY_KEY_LENGTH,
        description="Makes the request safe to retry. Sent again with the same key and body, "
        "the request queues nothing and answers what it first answered; with the same key and "
        "another body it is refused (422 `idempotency_key_reused`). One key per user action, "
        "e.g. a UUID. Omitted: every request queues.",
    ),
]
