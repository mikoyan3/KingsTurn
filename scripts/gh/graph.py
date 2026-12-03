# /// script
# requires-python = ">=3.12"
# ///
"""Render a spec's ticket dependency graph as Mermaid (paste into an issue, PR or doc).

    uv run scripts/gh/graph.py 12

Node styles: done = closed, ready = on the frontier, claimed = assigned,
blocked = waiting on blockers, todo = open but not yet `ready-for-agent`.
"""

from __future__ import annotations

import argparse
from typing import Any

from _gh import READY_LABEL, blocked_by, issue, open_blocker_count, sub_issues


def status(data: dict[str, Any]) -> str:
    if data["state"] == "closed":
        return "done"
    if open_blocker_count(data) > 0:
        return "blocked"
    if data.get("assignees"):
        return "claimed"
    labels = {label["name"] for label in data.get("labels", [])}
    return "ready" if READY_LABEL in labels else "todo"


def label(text: str) -> str:
    return text.replace('"', "'")


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("parent", type=int, help="spec or wayfinder map issue number")
    args = parser.parse_args()

    parent = issue(args.parent)
    children = sub_issues(args.parent)
    numbers = {c["number"] for c in children}

    lines = ["```mermaid", "flowchart TD"]
    lines.append(f'  P{args.parent}[["#{args.parent} {label(parent["title"])}"]]')
    for child in children:
        n = child["number"]
        lines.append(f'  I{n}["#{n} {label(child["title"])}"]:::{status(child)}')
    for child in children:
        for blocker in blocked_by(child["number"]):
            b = blocker["number"]
            source = f"I{b}" if b in numbers else f'X{b}["#{b} (outside spec)"]'
            lines.append(f"  {source} --> I{child['number']}")
    lines += [
        "  classDef done fill:#d3f9d8,stroke:#2b8a3e",
        "  classDef ready fill:#fff3bf,stroke:#e67700,stroke-width:2px",
        "  classDef claimed fill:#d0ebff,stroke:#1971c2",
        "  classDef blocked fill:#f1f3f5,stroke:#868e96,stroke-dasharray:4",
        "  classDef todo fill:#ffffff,stroke:#adb5bd",
        "```",
    ]
    print("\n".join(lines))


if __name__ == "__main__":
    main()
