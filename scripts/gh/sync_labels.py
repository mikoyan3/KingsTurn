# /// script
# requires-python = ">=3.12"
# ///
"""Create or update the repository's labels from `.github/labels.json` (idempotent).

uv run scripts/gh/sync_labels.py
"""

from __future__ import annotations

import json
from pathlib import Path

from _gh import gh

LABELS_FILE = Path(__file__).resolve().parents[2] / ".github" / "labels.json"


def main() -> None:
    labels = json.loads(LABELS_FILE.read_text(encoding="utf-8"))
    for label in labels:
        gh(
            "label",
            "create",
            label["name"],
            "--color",
            label["color"],
            "--description",
            label["description"],
            "--force",
        )
        print(f"ok  {label['name']}")
    print(f"{len(labels)} labels synced.")


if __name__ == "__main__":
    main()
