"""The SQL adapters of every persistence port behind one object, for the repository contract tests.

The in-memory double (``in_memory_games.py``) is one object serving the Games, Game queue, spend
and Evaluation ports, and the contract tests call it as such. The SQL side has one class per port
(#165); this hands each call to the one class that implements it, so every contract test runs
against the class of the port it exercises.
"""

from typing import Any

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import (
    SqlEvaluationRepository,
    SqlGameQueue,
    SqlGameRepository,
    SqlSpendRepository,
)


class SqlPorts:
    """``SqlGameRepository``, ``SqlGameQueue``, ``SqlSpendRepository`` and
    ``SqlEvaluationRepository`` over one database, answering as one object."""

    def __init__(self, database: Database) -> None:
        self._adapters = (
            SqlGameRepository(database),
            SqlGameQueue(database),
            SqlSpendRepository(database),
            SqlEvaluationRepository(database),
        )

    def __getattr__(self, name: str) -> Any:
        owners = [adapter for adapter in self._adapters if name in type(adapter).__dict__]
        if len(owners) != 1:  # no port has it, or two would: either is a wiring mistake
            raise AttributeError(name)
        return getattr(owners[0], name)
