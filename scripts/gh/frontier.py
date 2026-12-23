# /// script
# requires-python = ">=3.12"
# ///
"""List the frontier of the task graph: tickets an agent can start right now.

A ticket is on the frontier when it is open, labelled `ready-for-agent`, unassigned, and every
issue it is "blocked by" is closed.

    uv run scripts/gh/frontier.py                 # whole repo
    uv run scripts/gh/frontier.py --parent 12     # only tickets under spec #12
    uv run scripts/gh/frontier.py --json          # machine-readable, for orchestrators
"""

from __future__ import annotations

import argparse
import json
from typing import TypedDict

from _gh import (
    READY_LABEL,
    Issue,
    issue,
    open_blocker_count,
    open_issue_numbers,
    sub_issues,
)


class Row(TypedDict):
    """One ticket of the frontier, as `--json` prints it."""

    number: int
    title: str
    labels: list[str]
    url: str


def candidates(parent: int | None) -> list[Issue]:
    if parent is not None:
        return [ticket for ticket in sub_issues(parent) if ticket["state"] == "open"]
    return [issue(number) for number in open_issue_numbers(READY_LABEL, limit=500)]


def is_frontier(ticket: Issue) -> bool:
    labels = {label["name"] for label in ticket["labels"]}
    return (
        ticket["state"] == "open"
        and READY_LABEL in labels
        and not ticket["assignees"]
        and open_blocker_count(ticket) == 0
    )


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--parent", type=int, help="restrict to sub-issues of this spec/map issue")
    parser.add_argument("--json", action="store_true", help="print JSON instead of a table")
    args = parser.parse_args()

    frontier = sorted(
        (ticket for ticket in candidates(args.parent) if is_frontier(ticket)),
        key=lambda ticket: ticket["number"],
    )
    rows: list[Row] = [
        {
            "number": ticket["number"],
            "title": ticket["title"],
            "labels": sorted(label["name"] for label in ticket["labels"]),
            "url": ticket["html_url"],
        }
        for ticket in frontier
    ]
    if args.json:
        print(json.dumps(rows, indent=2))
        return
    if not rows:
        print("Frontier is empty: nothing is ready, unblocked and unclaimed.")
        return
    for row in rows:
        areas = ",".join(name for name in row["labels"] if name.startswith("area:"))
        print(f"#{row['number']:<5} {row['title']}  [{areas}]")


if __name__ == "__main__":
    main()
