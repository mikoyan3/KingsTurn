from fastapi.testclient import TestClient

from kingsturn import __version__
from kingsturn.config import Settings
from kingsturn.main import create_app


def test_health_reports_ok_with_version_and_environment() -> None:
    client = TestClient(create_app(Settings(environment="test")))

    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "version": __version__, "environment": "test"}


def test_cors_allows_configured_frontend_origin() -> None:
    client = TestClient(create_app(Settings(cors_origins=["http://localhost:5173"])))

    response = client.get("/api/health", headers={"Origin": "http://localhost:5173"})

    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
