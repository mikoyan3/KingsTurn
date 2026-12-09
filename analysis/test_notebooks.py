"""The notebooks run against the sample bundle and reproduce their figures (#34).

The sample holds the three scripted Games of ``backend/tests/played_experiment.py``. Fool's mate is
judged f3 Inaccuracy, e5 Best, g4 Blunder, Qh4# Great. Each Agent played all four of those Moves
(one Game each side), and Llama played f3 once more in the Game its opponent forfeited.
"""

import csv
from pathlib import Path

import nbformat
import pytest
from nbclient import NotebookClient

ANALYSIS = Path(__file__).parent
FIGURE = "move-class-distribution"


def run_notebook(name: str, figures: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Run the notebook top to bottom on the sample bundle, writing its figures to ``figures``."""
    monkeypatch.setenv("KINGSTURN_BUNDLE", str(ANALYSIS / "sample-bundle.zip"))
    monkeypatch.setenv("KINGSTURN_FIGURES", str(figures))
    notebook = nbformat.read(ANALYSIS / name, as_version=4)
    NotebookClient(
        notebook,
        timeout=120,
        kernel_name="python3",
        resources={"metadata": {"path": str(ANALYSIS)}},
    ).execute()


def test_the_move_class_distribution_counts_each_agents_judged_moves(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    run_notebook("move_class_distribution.ipynb", tmp_path, monkeypatch)

    with (tmp_path / f"{FIGURE}.csv").open(encoding="utf-8", newline="") as file:
        rows = list(csv.reader(file))
    assert rows == [
        ["agent", "great", "best", "good", "inaccuracy", "mistake", "blunder"],
        ["Llama-3.3-70B-Instruct · native-bare-v1", "1", "1", "0", "2", "0", "1"],
        ["gpt-4.1-mini · native-bare-v1", "1", "1", "0", "1", "0", "1"],
    ]


def test_the_same_bundle_gives_the_same_figure_file(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    for run in ("first", "second"):
        run_notebook("move_class_distribution.ipynb", tmp_path / run, monkeypatch)

    first, second = (tmp_path / run / f"{FIGURE}.svg" for run in ("first", "second"))
    assert "<svg" in first.read_text(encoding="utf-8")
    assert first.read_bytes() == second.read_bytes()
