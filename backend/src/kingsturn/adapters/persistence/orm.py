"""Declarative base shared by every ORM table, so migrations and tests see one metadata."""

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """Base class for KingsTurn ORM tables."""
