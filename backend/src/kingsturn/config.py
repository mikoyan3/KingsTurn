"""Application settings, read from environment variables (12-factor).

Every variable is prefixed with ``KINGSTURN_``; e.g. ``KINGSTURN_ENVIRONMENT=production``.
"""

from decimal import Decimal
from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from kingsturn.domain.spending import DEFAULT_GLOBAL_SPENDING_CAP_USD

# Not a ``type`` statement: Pydantic would publish it as a named schema, changing the API.
Environment = Literal["local", "test", "dev", "production"]


class Settings(BaseSettings):
    """Runtime configuration for the backend."""

    model_config = SettingsConfigDict(env_prefix="KINGSTURN_", extra="ignore")

    environment: Environment = "local"
    cors_origins: list[str] = ["http://localhost:5173"]
    # ``postgresql://`` or ``postgresql+psycopg://``; see ``_name_the_driver``.
    database_url: str | None = None
    # Microsoft Foundry resource, e.g. https://<name>.openai.azure.com.
    # Authenticates with Microsoft Entra ID unless an API key is set.
    foundry_endpoint: str | None = None
    foundry_api_key: SecretStr | None = None
    # Whether the API plays queued Games in its own process. Off in Azure, where the Game runner job
    # (a Container Apps Job, ADR-0034) plays them and the API scales to zero.
    game_worker_enabled: bool = True
    # How long the Game worker waits before looking for queued Games again when there are none.
    game_poll_interval_seconds: float = Field(default=1.0, gt=0, allow_inf_nan=False)
    # The global Spending cap (#27): no Game starts once all model-token spend plus the next
    # Game's estimate would exceed it. Each Experiment also has its own cap, stored with it.
    global_spending_cap_usd: Decimal = Field(default=DEFAULT_GLOBAL_SPENDING_CAP_USD, ge=0)
    # The Stockfish binary the Referee runs (#125). Unset: ``stockfish`` on the PATH, else the
    # Debian package's /usr/games/stockfish. Without one, Games are not evaluated.
    stockfish_path: str | None = None
    # Level for KingsTurn's own loggers (JSON lines on stdout, see kingsturn.observability).
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    # Level for third-party loggers (httpx, httpcore, azure.*). WARNING keeps one line per model
    # call and token fetch out of the stream; use INFO/DEBUG to see them while debugging.
    third_party_log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "WARNING"

    @field_validator("database_url")
    @classmethod
    def _name_the_driver(cls, url: str | None) -> str | None:
        """Read a plain ``postgresql://`` URL as one for psycopg, the driver KingsTurn ships.

        The Game runner job's scaler accepts only the plain form (#35), and both read one secret.
        """
        plain = "postgresql://"
        if url is None or not url.startswith(plain):
            return url
        return f"postgresql+psycopg://{url.removeprefix(plain)}"


@lru_cache
def get_settings() -> Settings:
    """Return the process-wide settings (cached)."""
    return Settings()
