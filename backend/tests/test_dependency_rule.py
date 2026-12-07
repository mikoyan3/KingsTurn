"""The HTTP adapter reaches persistence only through application ports (#106, CLAUDE.md rule 4).

The HTTP adapter imports no persistence table types and no SQL repository; it is given its
repositories by the application (``app.state``, built in ``main.py``).
"""

import ast
from pathlib import Path

import kingsturn

PACKAGE = Path(kingsturn.__file__).parent
# Rows and SQL repositories. The health endpoint's status types live in ``database`` and stay.
FORBIDDEN_FOR_HTTP = (
    "kingsturn.adapters.persistence.tables",
    "kingsturn.adapters.persistence.repositories",
)


def imported_modules(path: Path) -> set[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"))
    modules: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.module:
            modules.add(node.module)
        elif isinstance(node, ast.Import):
            modules.update(alias.name for alias in node.names)
    return modules


def test_the_http_adapter_imports_no_persistence_rows_or_repositories() -> None:
    for path in sorted((PACKAGE / "adapters" / "http").glob("*.py")):
        offending = sorted(m for m in imported_modules(path) if m.startswith(FORBIDDEN_FOR_HTTP))
        assert offending == [], f"{path.name} imports {offending}"
