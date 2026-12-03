"""Liveness endpoint used by Docker, Azure Container Apps probes and the frontend."""

from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel

from kingsturn import __version__
from kingsturn.adapters.persistence.database import NOT_CONFIGURED, DatabaseStatus
from kingsturn.config import Environment

router = APIRouter(tags=["ops"])


class DatabaseHealthResponse(BaseModel):
    """Database state. ``schema_up_to_date`` is ``null`` when the database cannot be asked."""

    status: DatabaseStatus
    schema_up_to_date: bool | None


class HealthResponse(BaseModel):
    """Service status reported by ``GET /api/health``."""

    status: Literal["ok"]
    version: str
    environment: Environment
    database: DatabaseHealthResponse


@router.get("/health")
def get_health(request: Request) -> HealthResponse:
    """Report that the API process is up, with its version, environment and database state.

    ``status`` stays ``ok`` while the process runs, even if the database is unreachable: this is a
    liveness check, and restarting the API would not fix the database.
    """
    database = request.app.state.dependencies.database
    db_health = database.health() if database is not None else NOT_CONFIGURED
    return HealthResponse(
        status="ok",
        version=__version__,
        environment=request.app.state.settings.environment,
        database=DatabaseHealthResponse(
            status=db_health.status, schema_up_to_date=db_health.schema_up_to_date
        ),
    )
