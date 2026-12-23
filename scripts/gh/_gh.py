"""Shared helpers for the GitHub task-graph scripts: a thin wrapper over the `gh` CLI."""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from functools import cache
from typing import Any, Literal, NotRequired, TypedDict

READY_LABEL = "ready-for-agent"


class Label(TypedDict):
    name: str


class DependencySummary(TypedDict, total=False):
    blocked_by: int
    """Open blockers only."""


class Issue(TypedDict):
    """The fields these scripts read of GitHub's REST issue."""

    number: int
    id: int
    title: str
    state: Literal["open", "closed"]
    html_url: str
    body: str | None
    labels: list[Label]
    assignees: list[object]
    issue_dependencies_summary: NotRequired[DependencySummary | None]


def gh(*args: str, input_text: str | None = None) -> str:
    """Run `gh` (with ``input_text`` on stdin, if given) and return stdout; exit on failure."""
    if shutil.which("gh") is None:
        sys.exit("error: GitHub CLI `gh` not found. Run scripts/bootstrap-dev.ps1 first.")
    result = subprocess.run(
        ["gh", *args],
        check=False,
        capture_output=True,
        text=True,
        encoding="utf-8",
        input=input_text,
    )
    if result.returncode != 0:
        sys.exit(f"error: gh {' '.join(args)}\n{result.stderr.strip()}")
    return result.stdout


def _gh_json(*args: str) -> Any:
    out = gh(*args)
    return json.loads(out) if out.strip() else None


@cache
def repo() -> str:
    """`owner/name` of the repository in the current directory."""
    return gh("repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner").strip()


def issue(number: int) -> Issue:
    found: Issue = _gh_json("api", f"repos/{repo()}/issues/{number}")
    return found


def database_id(number: int) -> int:
    """REST APIs for sub-issues and dependencies take the numeric database id, not `#number`."""
    return issue(number)["id"]


def _all_pages(path: str) -> list[Issue]:
    # --slurp wraps the pages in an outer list
    pages: list[list[Issue]] = _gh_json("api", "--paginate", "--slurp", path)
    return [found for page in pages for found in page]


def sub_issues(parent: int) -> list[Issue]:
    return _all_pages(f"repos/{repo()}/issues/{parent}/sub_issues")


def blocked_by(number: int) -> list[Issue]:
    return _all_pages(f"repos/{repo()}/issues/{number}/dependencies/blocked_by")


def open_issue_numbers(label: str, *, limit: int) -> list[int]:
    """The numbers of the open issues with ``label``, at most ``limit`` of them."""
    listed: list[dict[Literal["number"], int]] | None = _gh_json(
        "issue",
        "list",
        "--state",
        "open",
        "--label",
        label,
        "--limit",
        str(limit),
        "--json",
        "number",
    )
    return [found["number"] for found in listed or []]


def open_blocker_count(ticket: Issue) -> int:
    """Open blockers of an issue, from GitHub's dependency summary."""
    summary = ticket.get("issue_dependencies_summary") or {}
    return summary.get("blocked_by", 0)
