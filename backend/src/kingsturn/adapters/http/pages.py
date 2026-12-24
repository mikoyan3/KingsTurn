"""The ``limit`` and ``cursor`` of the list endpoints, and their ``next`` link (#166, ADR-0031).

A list endpoint serves the whole list without ``limit``, as it always has. With ``limit`` it serves
at most that many items; if more follow, the response has a ``Link: <...>; rel="next"`` header
(RFC 8288) whose URL is this one with the ``cursor`` of the next page. The body stays a JSON array,
so a client that never pages sees no change.
"""

from collections.abc import Callable, Sequence
from typing import Annotated
from uuid import UUID

from fastapi import Query, Request, Response

MAX_PAGE_SIZE = 500
"""The largest ``limit`` a request may ask for."""

type LimitQuery = Annotated[
    int | None,
    Query(
        ge=1,
        le=MAX_PAGE_SIZE,
        description="The most items to serve. Omitted: every item, in one response. When more "
        'follow, the `Link` header has the URL of the next page (`rel="next"`).',
    ),
]
type CursorQuery = Annotated[
    UUID | None,
    Query(
        description="Where the page starts: copied from the previous page's `next` link, never "
        "built by hand. Omitted: the first page."
    ),
]


def fetch_size(limit: int | None) -> int | None:
    """How many items to read for a page of ``limit``: one more, to know whether more follow."""
    return None if limit is None else limit + 1


def page[T](
    items: Sequence[T],
    limit: int | None,
    *,
    id_of: Callable[[T], UUID],
    request: Request,
    response: Response,
) -> list[T]:
    """The page of ``items`` (read with ``fetch_size``), with its ``next`` link if more follow."""
    if limit is None or len(items) <= limit:
        return list(items)
    kept = list(items[:limit])
    following = request.url.include_query_params(cursor=str(id_of(kept[-1])), limit=limit)
    response.headers["Link"] = f'<{following.path}?{following.query}>; rel="next"'
    return kept
