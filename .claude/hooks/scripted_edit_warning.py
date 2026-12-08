"""PreToolUse hook (Bash): warn when a shell command writes files through an inline script.

Inline `python - <<EOF`, `python -c` and `node -e` edits are how NUL bytes, swallowed `\\n`
escapes and garbled backticks reached the repo (retro 2026-12-08). The hook does not block: it
reminds the agent to use the Edit/Write tools and lets the command run.
"""

import json
import re
import sys

INLINE_SCRIPT = re.compile(r"\b(python3?|py)(\s+-\w+)*\s+(-\s*<<|-c\b)|\bnode\s+-e\b")
WRITES_FILES = re.compile(
    r"write_text|write_bytes|writelines|\.write\(|writeFileSync|open\([^)]*['\"][wa]b?['\"]"
)

REMINDER = (
    "This command edits files through an inline script. Edit and Write keep escapes, NUL bytes and "
    "line endings intact; use them for source and docs. Keep inline scripts for bulk mechanical "
    "changes, and run scripts/check_text_hygiene.py afterwards."
)


def main() -> None:
    command = json.load(sys.stdin).get("tool_input", {}).get("command", "")
    if INLINE_SCRIPT.search(command) and WRITES_FILES.search(command):
        json.dump(
            {
                "systemMessage": "Inline-script file edit: prefer Edit/Write.",
                "hookSpecificOutput": {
                    "hookEventName": "PreToolUse",
                    "additionalContext": REMINDER,
                },
            },
            sys.stdout,
        )


if __name__ == "__main__":
    main()
