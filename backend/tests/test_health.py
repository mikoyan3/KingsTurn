"""The health endpoints: the app answers, and says whether it reaches its database."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event

from kingsturn import __version__
from kingsturn.adapters.persistence.database import Database
from kingsturn.composition import AppDependencies
from kingsturn.config import Settings
from kingsturn.main import create_app


def test_health_reports_ok_with_version_and_environment() -> None:
    client = TestClient(create_app(Settings(environment="test")))

    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "version": __version__, "environment": "test"}


def test_health_does_not_touch_the_database() -> None:
    # Liveness must answer instantly even when the database is down (e.g. stopped when idle). The
    # attempts to connect are counted, because a failed one could be caught and go unseen.
    unreachable = Database("postgresql+psycopg://nobody:nothing@127.0.0.1:1/none")
    connections: list[str] = []
    event.listen(unreachable.engine, "do_connect", lambda *_: connections.append("attempt"))
    client = TestClient(create_app(Settings(), AppDependencies(database=unreachable)))

    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert connections == []


def test_cors_allows_configured_frontend_origin() -> None:
    client = TestClient(create_app(Settings(cors_origins=["http://localhost:5173"])))

    response = client.get("/api/health", headers={"Origin": "http://localhost:5173"})

    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_database_status_is_not_configured_without_a_database_url() -> None:
    client = TestClient(create_app(Settings(database_url=None)))

    body = client.get("/api/health/database").json()

    assert body == {"status": "not-configured", "schema_up_to_date": None}


def test_database_status_reports_migrated_database_as_ok_and_up_to_date(
    database: Database,
) -> None:
    client = TestClient(create_app(Settings(), AppDependencies(database=database)))

    body = client.get("/api/health/database").json()

    assert body == {"status": "ok", "schema_up_to_date": True}


@pytest.fixture
def unmigrated_database(empty_database_url: str) -> Iterator[Database]:
    db = Database(empty_database_url)
    yield db
    db.dispose()


def test_database_status_reports_unmigrated_database_as_outdated(
    unmigrated_database: Database,
) -> None:
    client = TestClient(create_app(Settings(), AppDependencies(database=unmigrated_database)))

    body = client.get("/api/health/database").json()

    assert body == {"status": "ok", "schema_up_to_date": False}


def test_database_status_reports_unreachable_database() -> None:
    unreachable = Database("postgresql+psycopg://nobody:nothing@127.0.0.1:1/none")
    client = TestClient(create_app(Settings(), AppDependencies(database=unreachable)))

    response = client.get("/api/health/database")

    assert response.status_code == 200
    assert response.json() == {"status": "unreachable", "schema_up_to_date": None}


def test_database_errors_other_than_connection_failures_count_as_unreachable(
    unmigrated_database: Database,
) -> None:
    # A broken migration-history table raises ProgrammingError, not OperationalError.
    with unmigrated_database.engine.begin() as connection:
        connection.exec_driver_sql("CREATE TABLE alembic_version (broken integer)")
    client = TestClient(create_app(Settings(), AppDependencies(database=unmigrated_database)))

    response = client.get("/api/health/database")

    assert response.status_code == 200
    assert response.json() == {"status": "unreachable", "schema_up_to_date": None}
