"""``scripts/check_text_hygiene.py``, run as CI and the pre-commit hook run it (#340).

It lives here because nothing in CI runs tests under ``scripts/``. Each test runs the script in a
Git repository of its own.
"""

import os
import subprocess
import sys
from pathlib import Path

import pytest

SCRIPT = Path(__file__).parents[2] / "scripts" / "check_text_hygiene.py"

pytestmark = pytest.mark.skipif(not SCRIPT.is_file(), reason="the API container has no scripts/")


def own_git_environment() -> dict[str, str]:
    """The environment without the ``GIT_*`` variables of a hook, which name this repository."""
    return {name: value for name, value in os.environ.items() if not name.startswith("GIT_")}


def git(repository: Path, *arguments: str) -> None:
    # Git from the PATH, as the script under test runs it, with this file's own arguments.
    subprocess.run(["git", *arguments], cwd=repository, env=own_git_environment(), check=True)  # noqa: S603, S607


@pytest.fixture
def repository(tmp_path: Path) -> Path:
    git(tmp_path, "init", "--quiet")
    return tmp_path


def track(repository: Path, name: str, content: bytes) -> Path:
    file = repository / name
    file.write_bytes(content)
    git(repository, "add", name)
    return file


def check_hygiene(repository: Path, *paths: str) -> subprocess.CompletedProcess[str]:
    # This interpreter runs the repository's own script.
    return subprocess.run(  # noqa: S603
        [sys.executable, "-I", str(SCRIPT), *paths],
        cwd=repository,
        env=own_git_environment(),
        capture_output=True,
        text=True,
        check=False,
    )


def test_a_nul_byte_in_a_tracked_file_fails_the_check_and_names_its_line(repository: Path) -> None:
    track(repository, "notes.md", b"first\nsecond \0\n")

    result = check_hygiene(repository)

    assert result.returncode == 1
    assert result.stdout == "notes.md:2: NUL byte (an escape expanded by a shell edit?)\n"


def test_a_named_path_that_does_not_exist_fails_the_check(repository: Path) -> None:
    result = check_hygiene(repository, "nope.md")

    assert result.returncode == 1
    assert result.stdout == "nope.md: not checked, it is not a file; name existing files\n"


def test_a_named_directory_fails_the_check_as_not_a_file(repository: Path) -> None:
    (repository / "docs").mkdir()

    result = check_hygiene(repository, "docs")

    assert result.returncode == 1
    assert result.stdout == "docs: not checked, it is not a file; name existing files\n"


def test_a_tracked_file_deleted_but_not_staged_passes_the_default_run(repository: Path) -> None:
    track(repository, "notes.md", b"first\n").unlink()

    result = check_hygiene(repository)

    assert result.returncode == 0
    assert result.stdout == ""
