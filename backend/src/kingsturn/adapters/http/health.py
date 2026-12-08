"""Health endpoints: liveness for probes, and the database status for people and dashboards."""

from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel

from kingsturn import __version__
from kingsturn.adapters.http.dependencies import DatabaseDep, SettingsDep
from kingsturn.adapters.persistence.database import NOT_CONFIGURED, DatabaseStatus
from kingsturn.config import Environment

router = APIRouter(tags=["ops"])


class HealthResponse(BaseModel):
    """Service status reported by ``GET /api/health``."""

    status: Literal["ok"]
    version: str
    environment: Environment


class DatabaseHealthResponse(BaseModel):
    """Database state. ``schema_up_to_date`` is ``null`` when the database cannot be asked."""

    status: DatabaseStatus
    schema_up_to_date: bool | None


@router.get("/health")
def get_health(settings: SettingsDep) -> HealthResponse:
    """Liveness: the API process is up. Used by Docker and Azure Container Apps probes.

    Deliberately does no I/O, so it answers instantly even when the database is stopped or slow;
    restarting the API would not fix the database anyway.
    """
    return HealthResponse(
        status="ok",
        version=__version__,
        environment=settings.environment,
    )


@router.get("/health/database")
def get_database_health(database: DatabaseDep) -> DatabaseHealthResponse:
    """Whether the database is reachable and its schema is at the newest migration.

    Not for probes: it opens a connection and may take up to the connect timeout to answer.
    """
    health = database.health() if database is not None else NOT_CONFIGURED
    return DatabaseHealthResponse(status=health.status, schema_up_to_date=health.schema_up_to_date)
