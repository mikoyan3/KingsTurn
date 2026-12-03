"""Liveness endpoint used by Docker, Azure Container Apps probes and the frontend."""

from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel

from kingsturn import __version__
from kingsturn.config import Environment

router = APIRouter(tags=["ops"])


class HealthResponse(BaseModel):
    """Service status reported by ``GET /api/health``."""

    status: Literal["ok"]
    version: str
    environment: Environment


@router.get("/health")
def get_health(request: Request) -> HealthResponse:
    """Report that the API process is up, with its version and environment."""
    return HealthResponse(
        status="ok",
        version=__version__,
        environment=request.app.state.settings.environment,
    )
