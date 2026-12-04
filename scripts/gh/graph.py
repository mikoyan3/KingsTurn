# /// script
# requires-python = ">=3.12"
# ///
"""Render a parent issue's ticket dependency graph as Mermaid, or keep it live in the issue.

    uv run scripts/gh/graph.py 19            # print the graph (paste into an issue, PR or doc)
    uv run scripts/gh/graph.py 19 --update   # write it into #19's description
    uv run scripts/gh/graph.py --update-labelled task-graph   # every open issue with that label

Node styles: done = closed (green), claimed = assigned, i.e. in progress (blue), ready = on the
frontier (orange), blocked = waiting on blockers (grey, dashed), todo = open but not yet
`ready-for-agent` (white). Arrows point from a blocker to the issue it blocks.

`--update` replaces the text between `<!-- task-graph:start -->` and `<!-- task-graph:end -->` in
the issue body (appending the section if it is missing) and skips the edit when nothing changed. The
`issue-graph` workflow runs it on issue events and on a schedule.
"""

from __future__ import annotations

import argparse
import json
from typing import Any

from _gh import READY_LABEL, blocked_by, gh, gh_json, issue, open_blocker_count, repo, sub_issues

START = "<!-- task-graph:start -->"
END = "<!-- task-graph:end -->"

STYLES = {
    "done": "fill:#d3f9d8,stroke:#2b8a3e",
    "claimed": "fill:#d0ebff,stroke:#1971c2,stroke-width:2px",
    "ready": "fill:#fff3bf,stroke:#e67700,stroke-width:2px",
    "blocked": "fill:#f1f3f5,stroke:#868e96,stroke-dasharray:4",
    "todo": "fill:#ffffff,stroke:#adb5bd",
}
LEGEND = {
    "done": "done",
    "claimed": "in progress",
    "ready": "ready",
    "blocked": "blocked",
    "todo": "todo",
}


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


def render(parent_number: int) -> str:
    """The Mermaid graph of ``parent_number``'s sub-issues and their blocking links."""
    parent = issue(parent_number)
    children = sub_issues(parent_number)
    numbers = {c["number"] for c in children}

    lines = ["```mermaid", "flowchart TD"]
    lines.append(f'  P{parent_number}[["#{parent_number} {label(parent["title"])}"]]')
    for child in children:
        n = child["number"]
        lines.append(f'  I{n}["#{n} {label(child["title"])}"]:::{status(child)}')
    for child in children:
        for blocker in blocked_by(child["number"]):
            b = blocker["number"]
            source = f"I{b}" if b in numbers else f'X{b}["#{b} (outside this graph)"]'
            lines.append(f"  {source} --> I{child['number']}")
    lines.append("  subgraph Legend")
    lines += [f'    L{name}["{text}"]:::{name}' for name, text in LEGEND.items()]
    lines.append("  end")
    lines += [f"  classDef {name} {style}" for name, style in STYLES.items()]
    lines.append("```")
    return "\n".join(lines)


def with_graph(body: str, graph: str) -> str:
    """``body`` with its task-graph section set to ``graph`` (added at the end if absent)."""
    note = "_Updated automatically by the issue-graph workflow; edit outside the markers._"
    section = f"{START}\n## Task graph\n\n{graph}\n\n{note}\n{END}"
    if START in body and END in body:
        before, rest = body.split(START, 1)
        after = rest.split(END, 1)[1]
        return f"{before}{section}{after}"
    return f"{body.rstrip()}\n\n{section}\n"


def update(parent_number: int) -> bool:
    """Write the graph into the issue body; return whether the body changed."""
    body = issue(parent_number).get("body") or ""
    new_body = with_graph(body, render(parent_number))
    if new_body == body:
        print(f"#{parent_number}: graph unchanged")
        return False
    gh(
        "api",
        "--method",
        "PATCH",
        f"repos/{repo()}/issues/{parent_number}",
        "--input",
        "-",
        input_text=json.dumps({"body": new_body}),
    )
    print(f"#{parent_number}: graph updated")
    return True


def labelled_open_issues(name: str) -> list[int]:
    items: list[dict[str, Any]] = gh_json(
        "issue", "list", "--label", name, "--state", "open", "--json", "number", "--limit", "200"
    )
    return [item["number"] for item in items or []]


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("parent", type=int, nargs="?", help="parent issue number")
    parser.add_argument("--update", action="store_true", help="write the graph into the issue")
    parser.add_argument(
        "--update-labelled", metavar="LABEL", help="update every open issue with this label"
    )
    args = parser.parse_args()

    if args.update_labelled:
        for number in labelled_open_issues(args.update_labelled):
            update(number)
    elif args.parent is None:
        parser.error("give a parent issue number, or --update-labelled LABEL")
    elif args.update:
        update(args.parent)
    else:
        print(render(args.parent))


if __name__ == "__main__":
    main()
