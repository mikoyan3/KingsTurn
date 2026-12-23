"""The notebooks run against the sample bundle and reproduce their figures (#34).

The sample holds the three scripted Games of ``backend/tests/played_experiment.py``. Fool's mate is
judged f3 Inaccuracy, e5 Best, g4 Blunder, Qh4# Great. Each Agent played all four of those Moves
(one Game each side), and Llama played f3 once more in the Game its opponent forfeited.
"""

import csv
import io
import json
import re
import zipfile
from collections.abc import Callable
from pathlib import Path

import nbformat
import pytest
from nbclient import NotebookClient
from nbclient.exceptions import CellExecutionError

ANALYSIS = Path(__file__).parent
APP = ANALYSIS.parent / "frontend" / "src"
FIGURE = "move-class-distribution"
SAMPLE = ANALYSIS / "sample-bundle.zip"


def run_notebook(
    name: str, figures: Path, monkeypatch: pytest.MonkeyPatch, bundle: Path = SAMPLE
) -> None:
    """Run the notebook top to bottom on ``bundle``, writing its figures to ``figures``."""
    monkeypatch.setenv("KINGSTURN_BUNDLE", str(bundle))
    monkeypatch.setenv("KINGSTURN_FIGURES", str(figures))
    notebook = nbformat.read(ANALYSIS / name, as_version=4)
    NotebookClient(
        notebook,
        timeout=120,
        kernel_name="python3",
        resources={"metadata": {"path": str(ANALYSIS)}},
    ).execute()


def bundle_with(path: Path, name: str, rewrite: Callable[[bytes], bytes]) -> Path:
    """A copy of the sample bundle at ``path``, with the file ``name`` in it rewritten."""
    with zipfile.ZipFile(SAMPLE) as sample, zipfile.ZipFile(path, "w") as bundle:
        for member in sample.namelist():
            content = sample.read(member)
            bundle.writestr(member, rewrite(content) if member == name else content)
    return path


def as_format_1(experiment_json: bytes) -> bytes:
    experiment = json.loads(experiment_json)
    experiment["format"] = "kingsturn.experiment/1"
    for version in experiment["harness_versions"]:
        del version["tools"]
    return json.dumps(experiment).encode()


def with_an_unknown_class(moves_csv: bytes) -> bytes:
    """``moves.csv`` with the first judged Move of a finished Game classed ``brilliant``."""
    reader = csv.DictReader(io.StringIO(moves_csv.decode("utf-8"), newline=""))
    rows = list(reader)
    judged = next(row for row in rows if row["game_status"] == "finished" and row["move_class"])
    judged["move_class"] = "brilliant"
    rewritten = io.StringIO(newline="")
    writer = csv.DictWriter(rewritten, fieldnames=reader.fieldnames or [])
    writer.writeheader()
    writer.writerows(rows)
    return rewritten.getvalue().encode("utf-8")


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


def test_a_bundle_exported_before_the_list_of_tools_still_gives_the_figure(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Format 1 is format 2 without ``tools`` in the Harness versions (#220)."""
    old = bundle_with(tmp_path / "format-1.zip", "experiment.json", as_format_1)

    run_notebook("move_class_distribution.ipynb", tmp_path, monkeypatch, old)

    assert (tmp_path / f"{FIGURE}.svg").exists()


def test_a_move_class_the_notebook_does_not_know_stops_it(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    unknown = bundle_with(tmp_path / "unknown.zip", "moves.csv", with_an_unknown_class)

    with pytest.raises(CellExecutionError, match=r"does not know: brilliant\. Add .* MOVE_CLASSES"):
        run_notebook("move_class_distribution.ipynb", tmp_path, monkeypatch, unknown)


def test_the_figure_names_and_colours_the_move_classes_as_the_apps_light_theme_does() -> None:
    notebook = nbformat.read(ANALYSIS / "move_class_distribution.ipynb", as_version=4)
    setup = next(cell for cell in notebook.cells if cell.id == "setup")
    printout = nbformat.v4.new_code_cell("print(json.dumps(MOVE_CLASSES))")
    notebook.cells = [setup, printout]
    NotebookClient(notebook, timeout=120, kernel_name="python3").execute()
    move_classes = json.loads(printout.outputs[0]["text"])

    light_theme = (APP / "index.css").read_text(encoding="utf-8").split("\n.dark {")[0]
    source = (APP / "shared" / "lib" / "moveClasses.ts").read_text(encoding="utf-8")
    entry = r"(\w+): \{\s*symbol: (?:'(.+?)'|null),\s*name: '(.+?)'"
    app_classes = {
        move_class: " ".join(filter(None, [name.removesuffix(" move"), symbol]))
        for move_class, symbol, name in re.findall(entry, source)
    }
    assert {move_class: label for move_class, (label, _) in move_classes.items()} == app_classes
    for move_class, (_, colour) in move_classes.items():
        assert f"--move-{move_class}: {colour};" in light_theme
