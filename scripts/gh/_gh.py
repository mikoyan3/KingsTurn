"""Shared helpers for the GitHub task-graph scripts: a thin wrapper over the `gh` CLI."""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from functools import cache
from typing import Any

READY_LABEL = "ready-for-agent"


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


def gh_json(*args: str) -> Any:
    out = gh(*args)
    return json.loads(out) if out.strip() else None


@cache
def repo() -> str:
    """`owner/name` of the repository in the current directory."""
    return gh("repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner").strip()


def issue(number: int) -> dict[str, Any]:
    data: dict[str, Any] = gh_json("api", f"repos/{repo()}/issues/{number}")
    return data


def database_id(number: int) -> int:
    """REST APIs for sub-issues and dependencies take the numeric database id, not `#number`."""
    return int(issue(number)["id"])


def sub_issues(parent: int) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = gh_json(
        "api", "--paginate", "--slurp", f"repos/{repo()}/issues/{parent}/sub_issues"
    )
    # --slurp wraps pages in an outer list
    return [i for page in items for i in page]


def blocked_by(number: int) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = gh_json(
        "api", "--paginate", "--slurp", f"repos/{repo()}/issues/{number}/dependencies/blocked_by"
    )
    return [i for page in items for i in page]


def open_blocker_count(data: dict[str, Any]) -> int:
    """Open blockers of an issue payload, via GitHub's dependency summary."""
    summary = data.get("issue_dependencies_summary") or {}
    return int(summary.get("blocked_by", 0))
