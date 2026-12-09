"""The notebooks' test data, ``analysis/sample-bundle.zip``, has the API's bundle format (#34).

The notebooks run without the backend, so nothing else would notice that a column they read was
renamed. The sample is the bundle of the three Games of ``played_experiment.py``: made by the fake
Model and the fake Referee, never research data. After a deliberate change of the format, rewrite it
with ``KINGSTURN_WRITE_SAMPLE_BUNDLE=1 uv run pytest tests/test_sample_bundle.py``.
"""

import csv
import io
import json
import os
import zipfile
from pathlib import Path

import pytest

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import EXPERIMENT_ID
from played_experiment import play_three_games, three_games_client

ANALYSIS = Path(__file__).parents[2] / "analysis"
SAMPLE = ANALYSIS / "sample-bundle.zip"


def fields(value: object, path: str = "") -> set[str]:
    """Every field name inside a JSON value, nested ones as dotted paths."""
    if isinstance(value, dict):
        nested = [fields(item, f"{path}.{name}") for name, item in value.items()]
        return {f"{path}.{name}" for name in value}.union(*nested)
    if isinstance(value, list):
        return set[str]().union(*(fields(item, f"{path}[]") for item in value))
    return set()


def shape(bundle: bytes) -> dict[str, list[str]]:
    """Each file of the bundle with its columns, or its fields for the JSON files."""
    with zipfile.ZipFile(io.BytesIO(bundle)) as archive:
        texts = {name: archive.read(name).decode("utf-8") for name in archive.namelist()}
    experiment = json.loads(texts["experiment.json"])
    return {
        "games.pgn": [],
        "experiment.json": [experiment["format"], *sorted(fields(experiment))],
        "model_calls.jsonl": list(json.loads(texts["model_calls.jsonl"].splitlines()[0])),
    } | {
        name: next(csv.reader(io.StringIO(text, newline="")))
        for name, text in texts.items()
        if name.endswith(".csv")
    }


@pytest.mark.skipif(not ANALYSIS.is_dir(), reason="the API container has no analysis/ folder")
def test_the_sample_bundle_has_the_format_the_api_exports(database: Database) -> None:
    with three_games_client(database) as api:
        play_three_games(api)
        exported = api.get(f"/api/experiments/{EXPERIMENT_ID}/export").content
    if os.environ.get("KINGSTURN_WRITE_SAMPLE_BUNDLE"):
        SAMPLE.write_bytes(exported)

    assert shape(SAMPLE.read_bytes()) == shape(exported)
