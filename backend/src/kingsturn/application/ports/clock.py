"""The ``Clock`` port: the wall clock the application reads (#150, #168).

Every timestamp the application stores comes from an injected ``Clock``, never from the system
clock directly, so tests pin time. ``composition.py`` provides the real one (UTC).
"""

from collections.abc import Callable
from datetime import datetime

type Clock = Callable[[], datetime]
"""Returns the current time as an aware ``datetime``."""
