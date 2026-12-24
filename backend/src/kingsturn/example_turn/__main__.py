"""Write the "How it works" page's example Turn (#292;
``docs/thesis/how-it-works-page.md`` §16.1).

Usage (from backend/, so the kingsturn package is importable)::

    uv run python -m kingsturn.example_turn <output.json>

``npm run generate:facts`` in ``frontend/`` runs this with the page's facts file and then counts the
tokens. The file is the same bytes on every machine: UTF-8, two-space indents, LF line ends.
"""

import json
import sys
from pathlib import Path

import anyio

from kingsturn.example_turn.generate import example_turn
from kingsturn.example_turn.referee_facts import read_recorded_lines


async def write_example_turn(output: Path) -> int:
    """Generate the facts from the recorded Referee lines and write them to ``output``."""
    facts = await example_turn(read_recorded_lines())
    document = json.dumps(facts, indent=2, ensure_ascii=False) + "\n"
    await anyio.Path(output).write_text(document, encoding="utf-8", newline="\n")
    return 0


def main(argv: list[str]) -> int:
    if len(argv) != 1:
        sys.stderr.write("usage: python -m kingsturn.example_turn <output.json>\n")
        return 2
    return anyio.run(write_example_turn, Path(argv[0]))


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
