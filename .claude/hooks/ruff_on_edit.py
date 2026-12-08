"""PostToolUse hook (Edit|Write): format and lint-fix an edited backend Python file with ruff.

Ruff findings (E501, I001, RUF100) used to surface only at the next full check or in CI (retro
2026-12-08). The hook fixes what ruff can fix in place and hands what is left back to the agent.
"""

import json
import os
import subprocess
import sys
from pathlib import Path


def main() -> None:
    payload = json.load(sys.stdin)
    raw = payload.get("tool_input", {}).get("file_path") or ""
    project = Path(os.environ.get("CLAUDE_PROJECT_DIR") or Path(__file__).resolve().parents[2])
    backend = project / "backend"
    path = Path(raw).resolve()
    if path.suffix != ".py" or not path.is_relative_to(backend.resolve()) or not path.exists():
        return

    def ruff(*args: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            ["uv", "run", "--quiet", "ruff", *args, str(path)],
            cwd=backend,
            capture_output=True,
            text=True,
            check=False,
        )

    ruff("format")
    left = ruff("check", "--fix", "--output-format", "concise")
    if left.returncode != 0:
        json.dump(
            {
                "hookSpecificOutput": {
                    "hookEventName": "PostToolUse",
                    "additionalContext": "ruff formatted the file; these findings are left:\n"
                    + left.stdout.strip(),
                },
            },
            sys.stdout,
        )


if __name__ == "__main__":
    main()
