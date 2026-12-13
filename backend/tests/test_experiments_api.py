"""The configuration as served: ``GET /api/experiments`` and its Agents and Harnesses (#106).

Characterization tests: the JSON in ``fixtures/golden/experiments_slice_one.json`` was captured from
``main`` before the HTTP adapter read the configuration through the configuration repository port
(#106), and it must stay byte for byte the same. The seeded ids are fixed, so nothing is normalised.
It was regenerated in #30, which added ``games``, ``spend_usd`` and ``status`` to each
Experiment, and in #222, which added ``explanation_sentence_version`` to each Harness version; every
field it had before kept its value.
"""

from pathlib import Path

from fastapi.testclient import TestClient

from app_client import app_client
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.composition import AppDependencies
from kingsturn.config import Settings
from kingsturn.main import create_app

GOLDEN_EXPERIMENTS = Path(__file__).parent / "fixtures" / "golden" / "experiments_slice_one.json"


def test_the_experiments_are_served_exactly_as_before(database: Database) -> None:
    seed_slice_one(database)
    client = app_client(database)

    body = client.get("/api/experiments").text

    assert body == GOLDEN_EXPERIMENTS.read_text(encoding="utf-8")


def test_listing_experiments_without_a_database_is_503() -> None:
    client = TestClient(create_app(Settings(), AppDependencies()))

    response = client.get("/api/experiments")

    assert response.status_code == 503
    assert response.json()["detail"] == "No database is configured."
    assert response.json()["code"] == "no_database"  # the shape: test_problem_details_api.py
