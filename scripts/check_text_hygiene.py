"""Fail when a tracked text file contains a NUL byte.

Inline-script edits have written real NUL bytes into source and docs (`\\u0000` and `\\x00` escapes
expanded by the shell; retro 2026-12-08). Git then treats the file as binary, so diffs, `git grep`
and reviews silently skip it. Line endings need no check here: `.gitattributes` normalises them.

Usage: uv run scripts/check_text_hygiene.py [paths...]   (default: every tracked file)
"""

import subprocess
import sys
from pathlib import Path

BINARY_SUFFIXES = {
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".ico",
    ".webp",
    ".woff",
    ".woff2",
    ".bin",
    ".zip",
}


def tracked_files() -> list[str]:
    out = subprocess.run(
        ["git", "ls-files", "-z"],
        capture_output=True,
        check=True,
    ).stdout
    return [name for name in out.decode().split("\0") if name]


def main(argv: list[str]) -> int:
    # A tracked file may be deleted and not yet staged, so only a path named by hand must exist.
    offenders = [
        f"{name}: not checked, there is no such file; name existing files"
        for name in argv
        if not Path(name).is_file()
    ]
    for name in argv or tracked_files():
        path = Path(name)
        if path.suffix.lower() in BINARY_SUFFIXES or not path.is_file():
            continue
        content = path.read_bytes()
        if b"\0" in content:
            line = content[: content.index(b"\0")].count(b"\n") + 1
            offenders.append(f"{name}:{line}: NUL byte (an escape expanded by a shell edit?)")
    for offender in offenders:
        print(offender)
    return 1 if offenders else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
