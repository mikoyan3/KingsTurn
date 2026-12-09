"""Keyset pages (#166, ADR-0031): the rows after a given row, in a list's own order."""

from collections.abc import Sequence
from typing import Any
from uuid import UUID

from sqlalchemy import ColumnElement, select, tuple_
from sqlalchemy.orm import InstrumentedAttribute, Session

from kingsturn.application.ports.pages import UnknownCursor


def after_row(
    session: Session,
    id_column: InstrumentedAttribute[UUID],
    after: UUID,
    order: Sequence[InstrumentedAttribute[Any]],
    *,
    within: ColumnElement[bool] | None = None,
) -> ColumnElement[bool]:
    """The condition "comes after the row ``after`` in ``order``"; ``order`` must be unique.

    Raises ``UnknownCursor`` if no row has the id ``after`` (and meets ``within``, the list's own
    condition, e.g. "of this Game").
    """
    statement = select(*order).where(id_column == after)
    if within is not None:
        statement = statement.where(within)
    anchor = session.execute(statement).one_or_none()
    if anchor is None:
        raise UnknownCursor(after)
    return tuple_(*order) > tuple_(*anchor)
