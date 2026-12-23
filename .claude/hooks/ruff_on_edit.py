"""PostToolUse hook (Edit|Write): format and lint-fix an edited backend Python file with ruff.

Ruff findings (E501, I001, RUF100) used to surface only at the next full check or in CI (retro
2026-12-08). The hook fixes what ruff can fix in place and hands what is left back to the agent.

Unused imports and variables are reported, never removed: an edit often adds an import before the
edit that uses it, and removing it in between would break the next step.
"""

import json
import subprocess
import sys
from pathlib import Path

KEEP_UNUSED = "F401,F841"


def checkout_root(path: Path) -> Path | None:
    """The git checkout (main or worktree) the file lives in."""
    found = subprocess.run(
        ["git", "-C", str(path.parent), "rev-parse", "--show-toplevel"],
        capture_output=True,
        text=True,
        check=False,
    )
    return Path(found.stdout.strip()).resolve() if found.returncode == 0 else None


def main() -> None:
    payload = json.load(sys.stdin)
    file_path = payload.get("tool_input", {}).get("file_path") or ""
    if not file_path.endswith(".py"):
        return
    path = Path(file_path).resolve()
    root = checkout_root(path) if path.exists() else None
    if root is None or not path.is_relative_to(root / "backend"):
        return
    backend = root / "backend"

    def ruff(*args: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            ["uv", "run", "--quiet", "ruff", *args, str(path)],
            cwd=backend,
            capture_output=True,
            text=True,
            check=False,
        )

    formatting = ruff("format")
    left = ruff("check", "--fix", "--unfixable", KEEP_UNUSED, "--output-format", "concise")
    if formatting.returncode == 0 and left.returncode == 0:
        return
    report = (
        "ruff formatted the file"
        if formatting.returncode == 0
        else f"ruff could not format the file: {formatting.stderr.strip()}"
    )
    if left.returncode != 0:
        findings = left.stdout.strip() or left.stderr.strip()
        report += f"\nThese findings are left:\n{findings}"
    json.dump(
        {"hookSpecificOutput": {"hookEventName": "PostToolUse", "additionalContext": report}},
        sys.stdout,
    )


if __name__ == "__main__":
    main()
