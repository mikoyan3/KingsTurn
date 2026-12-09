"""Reading a list a page at a time (#166, ADR-0031).

A list port takes ``after`` (the id of the last item already read; ``None`` from the start) and
``limit`` (the most items to return; ``None`` for all the rest). Items come in the list's own
order, so the pages read one after another serve every item exactly once.
"""


class UnknownCursor(LookupError):  # noqa: N818 - domain wording
    """The ``after`` id names no item of the list, so where the page starts is unknown."""
