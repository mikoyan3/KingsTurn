"""Every checker suppression names what it silences and says why (PY-2, #163).

A ``# type: ignore`` names its mypy error code and a ``# noqa`` its ruff rule. The reason is written
after the code on the same line, or in a comment on the line directly above. Comments are read with
``tokenize``, so the patterns may appear in strings (like this one) without counting.
"""

import io
import re
import tokenize
from pathlib import Path

import kingsturn

BACKEND = Path(kingsturn.__file__).parents[2]
CHECKED = (BACKEND / "src" / "kingsturn", BACKEND / "tests")

SUPPRESSION = re.compile(r"#\s*(?P<kind>type:\s*ignore|noqa)(?P<rest>.*)$")
CODES = {
    "type:ignore": re.compile(r"^\[[a-z0-9-]+(,\s*[a-z0-9-]+)*\]"),
    "noqa": re.compile(r"^:\s*[A-Z]+[0-9]+(,\s*[A-Z]+[0-9]+)*"),
}


def comments(source: str) -> dict[int, str]:
    """The comment on each line that has one, keyed by line number."""
    tokens = tokenize.generate_tokens(io.StringIO(source).readline)
    return {t.start[0]: t.string for t in tokens if t.type == tokenize.COMMENT}


def is_whole_line_comment(lines: list[str], number: int) -> bool:
    return 1 <= number <= len(lines) and lines[number - 1].lstrip().startswith("#")


def unexplained_suppressions(path: Path) -> list[str]:
    source = path.read_text(encoding="utf-8")
    lines = source.splitlines()
    found: list[str] = []
    for number, comment in comments(source).items():
        match = SUPPRESSION.search(comment)
        if match is None:
            continue
        kind = re.sub(r"\s+", "", match["kind"])
        rest = match["rest"]
        code = CODES[kind].match(rest)
        where = f"{path.relative_to(BACKEND).as_posix()}:{number}"
        if code is None:
            found.append(f"{where} {kind} without a code")
            continue
        reason = rest[code.end() :].strip(" -#")
        if not reason and not is_whole_line_comment(lines, number - 1):
            found.append(f"{where} {kind} without a reason")
    return found


def python_files(root: Path) -> list[Path]:
    """The sources under ``root``; finding none would let the rule pass unchecked."""
    files = sorted(root.rglob("*.py"))
    assert files, f"no Python files under {root}"
    return files


def test_every_suppression_names_its_code_and_gives_a_reason() -> None:
    found = [
        problem
        for root in CHECKED
        for path in python_files(root)
        for problem in unexplained_suppressions(path)
    ]
    assert found == [], "\n".join(found)
