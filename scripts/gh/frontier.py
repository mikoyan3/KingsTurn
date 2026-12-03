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
from typing import Any

from _gh import READY_LABEL, gh_json, issue, open_blocker_count, sub_issues


def candidates(parent: int | None) -> list[dict[str, Any]]:
    if parent is not None:
        return [i for i in sub_issues(parent) if i["state"] == "open"]
    listed: list[dict[str, Any]] = gh_json(
        "issue",
        "list",
        "--state",
        "open",
        "--label",
        READY_LABEL,
        "--limit",
        "500",
        "--json",
        "number",
    )
    return [issue(i["number"]) for i in listed]


def is_frontier(data: dict[str, Any]) -> bool:
    labels = {label["name"] for label in data.get("labels", [])}
    return (
        data["state"] == "open"
        and READY_LABEL in labels
        and not data.get("assignees")
        and open_blocker_count(data) == 0
    )


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--parent", type=int, help="restrict to sub-issues of this spec/map issue")
    parser.add_argument("--json", action="store_true", help="print JSON instead of a table")
    args = parser.parse_args()

    frontier = sorted(
        (i for i in candidates(args.parent) if is_frontier(i)), key=lambda i: i["number"]
    )
    rows = [
        {
            "number": i["number"],
            "title": i["title"],
            "labels": sorted(label["name"] for label in i["labels"]),
            "url": i["html_url"],
        }
        for i in frontier
    ]
    if args.json:
        print(json.dumps(rows, indent=2))
        return
    if not rows:
        print("Frontier is empty: nothing is ready, unblocked and unclaimed.")
        return
    for row in rows:
        areas = ",".join(lbl for lbl in row["labels"] if lbl.startswith("area:"))
        print(f"#{row['number']:<5} {row['title']}  [{areas}]")


if __name__ == "__main__":
    main()
