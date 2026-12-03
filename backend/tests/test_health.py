from fastapi.testclient import TestClient

from conftest import DatabaseServer
from kingsturn import __version__
from kingsturn.adapters.persistence.database import Database
from kingsturn.config import Settings
from kingsturn.main import AppDependencies, create_app


def test_health_reports_ok_with_version_and_environment() -> None:
    client = TestClient(create_app(Settings(environment="test")))

    response = client.get("/api/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["version"] == __version__
    assert body["environment"] == "test"


def test_cors_allows_configured_frontend_origin() -> None:
    client = TestClient(create_app(Settings(cors_origins=["http://localhost:5173"])))

    response = client.get("/api/health", headers={"Origin": "http://localhost:5173"})

    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_health_reports_database_not_configured_without_a_database_url() -> None:
    client = TestClient(create_app(Settings(database_url=None)))

    body = client.get("/api/health").json()

    assert body["database"] == {"status": "not-configured", "schema_up_to_date": None}


def test_health_reports_migrated_database_as_ok_and_up_to_date(database: Database) -> None:
    client = TestClient(create_app(Settings(), AppDependencies(database=database)))

    body = client.get("/api/health").json()

    assert body["database"] == {"status": "ok", "schema_up_to_date": True}


def test_health_reports_unmigrated_database_as_outdated(database_server: DatabaseServer) -> None:
    empty = Database(database_server.create().render_as_string(hide_password=False))
    client = TestClient(create_app(Settings(), AppDependencies(database=empty)))

    body = client.get("/api/health").json()

    assert body["database"] == {"status": "ok", "schema_up_to_date": False}
    empty.dispose()


def test_health_reports_unreachable_database_without_failing_liveness() -> None:
    unreachable = Database("postgresql+psycopg://nobody:nothing@127.0.0.1:1/none")
    client = TestClient(create_app(Settings(), AppDependencies(database=unreachable)))

    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json()["database"] == {"status": "unreachable", "schema_up_to_date": None}
