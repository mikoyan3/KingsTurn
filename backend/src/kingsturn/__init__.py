"""KingsTurn: comparing AI models through chess."""

from importlib.metadata import PackageNotFoundError, version

try:
    __version__ = version("kingsturn")
except PackageNotFoundError:  # running from a source tree without installation
    __version__ = "0.0.0"
