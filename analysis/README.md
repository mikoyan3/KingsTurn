# Analysis

Notebooks that read an Experiment's Export bundle and regenerate the thesis figures. They never touch
the database or the API, so a figure can be traced to one notebook and one bundle (product design §8).

| File | What it is |
| --- | --- |
| `move_class_distribution.ipynb` | The share of each move class among each Agent's judged Moves |
| `sample-bundle.zip` | A bundle of three scripted test Games (fake Model, fake Referee). **Not research data** |
| `test_notebooks.py` | Runs each notebook on the sample bundle and checks its numbers, and that the move classes are named and coloured as in the app (CI runs it) |

## Regenerate a figure

1. Download the bundle: open the Experiment and choose **Download Export bundle**.
2. From this folder, point the notebook at it and open it in Jupyter:

```powershell
$env:KINGSTURN_BUNDLE = "C:\path\to\experiment-name.zip"
```

```powershell
uv run --with jupyterlab jupyter lab move_class_distribution.ipynb
```

3. Run all cells. The figure (SVG) and its numbers (CSV) are written to `figures/`, or to the folder in
   `KINGSTURN_FIGURES`. The same bundle gives the same SVG file. `figures/` is git-ignored.

The bundle's files and columns are documented in
[`docs/thesis/experiments.md`](../docs/thesis/experiments.md), "Export bundle". Commit notebooks without
outputs.

## When the bundle format changes

`backend/tests/test_sample_bundle.py` fails if the sample no longer has the format the API exports.
Rewrite it from `backend/`, then update the notebooks:

```powershell
$env:KINGSTURN_WRITE_SAMPLE_BUNDLE = "1"; uv run pytest tests/test_sample_bundle.py; Remove-Item Env:KINGSTURN_WRITE_SAMPLE_BUNDLE
```
