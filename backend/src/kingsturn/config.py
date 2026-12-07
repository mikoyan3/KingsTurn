"""Application settings, read from environment variables (12-factor).

Every variable is prefixed with ``KINGSTURN_``; e.g. ``KINGSTURN_ENVIRONMENT=production``.
"""

from functools import lru_cache
from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

Environment = Literal["local", "test", "dev", "production"]


class Settings(BaseSettings):
    """Runtime configuration for the backend."""

    model_config = SettingsConfigDict(env_prefix="KINGSTURN_", extra="ignore")

    environment: Environment = "local"
    cors_origins: list[str] = ["http://localhost:5173"]
    database_url: str | None = None
    # Microsoft Foundry resource, e.g. https://<name>.openai.azure.com.
    # Authenticates with Microsoft Entra ID unless an API key is set.
    foundry_endpoint: str | None = None
    foundry_api_key: SecretStr | None = None
    # How long the Game worker waits before looking for queued Games again when there are none.
    game_poll_interval_seconds: float = 1.0
    # The Stockfish binary the Referee runs (#125). Unset: ``stockfish`` on the PATH, else the
    # Debian package's /usr/games/stockfish. Without one, Games are not evaluated.
    stockfish_path: str | None = None
    # Level for KingsTurn's own loggers (JSON lines on stdout, see kingsturn.observability).
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    # Level for third-party loggers (httpx, httpcore, azure.*). WARNING keeps one line per model
    # call and token fetch out of the stream; use INFO/DEBUG to see them while debugging.
    third_party_log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "WARNING"


@lru_cache
def get_settings() -> Settings:
    """Return the process-wide settings (cached)."""
    return Settings()
