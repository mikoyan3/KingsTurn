"""Where the Referee's Stockfish binary comes from (#164, audit ARCH-8).

``KINGSTURN_STOCKFISH_PATH`` is read once, by ``Settings.stockfish_path``; the engine adapter only
looks on the PATH and in the Debian package's place when no path is configured.
"""

import pytest

from kingsturn.adapters.engine.stockfish import DEBIAN_STOCKFISH, find_stockfish
from kingsturn.config import Settings


def test_the_adapter_does_not_read_the_environment_itself(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("KINGSTURN_STOCKFISH_PATH", "/from/the/environment")
    monkeypatch.setenv("PATH", "")

    # With an empty PATH, only Debian's place is left, and only where it is installed.
    assert find_stockfish() in {None, str(DEBIAN_STOCKFISH)}


def test_the_configured_path_comes_from_the_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("KINGSTURN_STOCKFISH_PATH", "/from/the/environment")

    assert Settings().stockfish_path == "/from/the/environment"
