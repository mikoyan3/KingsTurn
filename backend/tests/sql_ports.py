"""The SQL adapters of every persistence port behind one object, for the repository contract tests.

The in-memory double (``in_memory_games.py``) is one object serving the Games, Game queue, spend
and Evaluation ports, and the contract tests call it as such. The SQL side has one class per port
(#165); ``SqlPorts`` is all of them at once, so every contract test runs against the class of the
port it exercises. ``GamePorts`` types both, so mypy checks each call of a contract test against
the ports.
"""

from typing import Protocol

from kingsturn.adapters.persistence.repositories import (
    SqlEvaluationRepository,
    SqlGameQueue,
    SqlGameRepository,
    SqlSpendRepository,
)
from kingsturn.application.ports.evaluations import EvaluationRepository
from kingsturn.application.ports.games import GameQueue, GameRepository, SpendRepository


class GamePorts(GameRepository, GameQueue, SpendRepository, EvaluationRepository, Protocol):
    """What the contract tests call: one object answering the four ports."""


class SqlPorts(SqlGameRepository, SqlGameQueue, SqlSpendRepository, SqlEvaluationRepository):
    """The four SQL adapters over one database, as one object.

    Each adapter's constructor keeps the same thing from the database, so the first one's serves
    them all.
    """
