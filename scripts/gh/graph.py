# /// script
# requires-python = ">=3.13"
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
from typing import Literal

from _gh import (
    READY_LABEL,
    Issue,
    blocked_by,
    gh,
    issue,
    open_blocker_count,
    open_issue_numbers,
    repo,
    sub_issues,
)

START = "<!-- task-graph:start -->"
END = "<!-- task-graph:end -->"

type NodeStatus = Literal["done", "claimed", "ready", "blocked", "todo"]

STYLES: dict[NodeStatus, str] = {
    "done": "fill:#d3f9d8,stroke:#2b8a3e",
    "claimed": "fill:#d0ebff,stroke:#1971c2,stroke-width:2px",
    "ready": "fill:#fff3bf,stroke:#e67700,stroke-width:2px",
    "blocked": "fill:#f1f3f5,stroke:#868e96,stroke-dasharray:4",
    "todo": "fill:#ffffff,stroke:#adb5bd",
}
LEGEND: dict[NodeStatus, str] = {
    "done": "done",
    "claimed": "in progress",
    "ready": "ready",
    "blocked": "blocked",
    "todo": "todo",
}


def status(ticket: Issue) -> NodeStatus:
    if ticket["state"] == "closed":
        return "done"
    if open_blocker_count(ticket) > 0:
        return "blocked"
    if ticket["assignees"]:
        return "claimed"
    labels = {label["name"] for label in ticket["labels"]}
    return "ready" if READY_LABEL in labels else "todo"


def mermaid_text(text: str) -> str:
    return text.replace('"', "'")


def render(parent_number: int) -> str:
    """The Mermaid graph of ``parent_number``'s sub-issues and their blocking links."""
    parent = issue(parent_number)
    children = sub_issues(parent_number)
    numbers = {child["number"] for child in children}

    lines = ["```mermaid", "flowchart TD"]
    lines.append(f'  P{parent_number}[["#{parent_number} {mermaid_text(parent["title"])}"]]')
    for child in children:
        number = child["number"]
        title = mermaid_text(child["title"])
        lines.append(f'  I{number}["#{number} {title}"]:::{status(child)}')
    for child in children:
        for blocker in blocked_by(child["number"]):
            number = blocker["number"]
            source = (
                f"I{number}"
                if number in numbers
                else f'X{number}["#{number} (outside this graph)"]'
            )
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


def update(parent_number: int) -> None:
    """Write the graph into the issue body, unless it is there already."""
    body = issue(parent_number)["body"] or ""
    new_body = with_graph(body, render(parent_number))
    if new_body == body:
        print(f"#{parent_number}: graph unchanged")
        return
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
        for number in open_issue_numbers(args.update_labelled, limit=200):
            update(number)
    elif args.parent is None:
        parser.error("give a parent issue number, or --update-labelled LABEL")
    elif args.update:
        update(args.parent)
    else:
        print(render(args.parent))


if __name__ == "__main__":
    main()
