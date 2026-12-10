"""Fail when a workflow uses a third-party action that is not pinned to a full commit SHA (#45).

A tag such as `@v4` can be moved to other code at any time, and that code then runs with the job's
token. GitHub's own `actions/*` stay on major tags. The `# vX.Y.Z` comment is required too: it is
what a reader, and Dependabot when it raises the pin, go by.

Usage: uv run scripts/check_action_pins.py [workflow files...]   (default: every workflow)
"""

import re
import sys
from pathlib import Path

WORKFLOWS = Path(__file__).resolve().parent.parent / ".github" / "workflows"
USES = re.compile(r"^\s*(?:-\s+)?uses:\s*(?P<action>\S+)(?P<rest>.*)$")
PINNED = re.compile(r"@[0-9a-f]{40}$")
VERSION_COMMENT = re.compile(r"^\s+# v\d+\.\d+\.\d+\s*$")


def main(argv: list[str]) -> int:
    paths = [Path(name) for name in argv] or sorted(WORKFLOWS.glob("*.y*ml"))
    offenders = []
    for path in paths:
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
            match = USES.match(line)
            if match is None or match["action"].startswith(("actions/", "./")):
                continue
            if not (PINNED.search(match["action"]) and VERSION_COMMENT.match(match["rest"])):
                offenders.append(
                    f"{path}:{number}: {match['action']} is not pinned as @<commit SHA> # vX.Y.Z"
                )
    for offender in offenders:
        print(offender)
    return 1 if offenders else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
