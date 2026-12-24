"""The Game runner job (#35, ADR-0034): ``python -m kingsturn.runner`` plays one Game and exits.

In Azure this is the Container Apps Job ``caj-kingsturn-runner``, started while the database's
``game_runner_demand`` view asks for a runner. One execution plays at most one Game, so the job's
timeout bounds a single Game and CD can change the job's image between two Games.
"""

import asyncio
import logging

from kingsturn.composition import AppDependencies, SqlRepositories, game_worker
from kingsturn.config import Settings, get_settings
from kingsturn.observability import configure_logging

logger = logging.getLogger(__name__)


async def run(settings: Settings, dependencies: AppDependencies) -> int:
    """Play at most one queued Game. Return the process's exit code: 1 if it is not configured."""
    repositories = (
        None if dependencies.database is None else SqlRepositories.of(dependencies.database)
    )
    worker = game_worker(settings, dependencies, repositories)
    if worker is None:
        logger.error(
            "The Game runner job needs both KINGSTURN_DATABASE_URL and KINGSTURN_FOUNDRY_ENDPOINT",
            extra={
                "database_configured": dependencies.database is not None,
                "model_client_configured": dependencies.model_client is not None,
            },
        )
        return 1
    try:
        played = await worker.run_one_game()
    finally:
        await dependencies.aclose()
    if played is None:
        logger.info("The Game runner job played no Game")
    return 0


def main() -> int:
    settings = get_settings()
    configure_logging(settings.log_level, settings.third_party_log_level)
    return asyncio.run(run(settings, AppDependencies.from_settings(settings)))


if __name__ == "__main__":
    raise SystemExit(main())
