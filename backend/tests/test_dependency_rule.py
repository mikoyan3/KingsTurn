"""The HTTP adapter reaches persistence only through application ports (#106, CLAUDE.md rule 4).

The HTTP adapter imports no persistence table types and no SQL repository; it is given its
repositories, clock and Model client by ``main.py``, through the typed ``Depends`` providers of
``adapters/http/dependencies.py`` (#150).

The application layer imports no ``asyncio`` (#149, ADR-0015): it is written against anyio, and
asyncio is allowed only at the hosting edge (the lifespan's background task in ``main.py``) and
inside the python-chess engine adapter.

The domain performs no file I/O (ADR-0002, #168): data such as the Opening book is read at the edge.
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


def test_the_application_layer_imports_no_asyncio() -> None:
    """Application code is written against anyio (ADR-0015); asyncio stays at the edges."""
    for path in sorted((PACKAGE / "application").rglob("*.py")):
        offending = sorted(
            m for m in imported_modules(path) if m == "asyncio" or m.startswith("asyncio.")
        )
        assert offending == [], f"{path.relative_to(PACKAGE).as_posix()} imports {offending}"


HTTP_PROVIDERS = "dependencies.py"
"""The one HTTP module that reads ``app.state`` (#150); every route asks it through ``Depends``."""
WALL_CLOCK = {
    ("datetime", "now"),
    ("datetime", "utcnow"),
    ("datetime", "today"),
    ("date", "today"),
    ("time", "time"),
}


def test_only_the_providers_module_reads_app_state() -> None:
    for path in sorted((PACKAGE / "adapters" / "http").glob("*.py")):
        if path.name == HTTP_PROVIDERS:
            continue
        assert ".state" not in path.read_text(encoding="utf-8"), f"{path.name} reads app.state"


def test_no_http_module_reads_the_wall_clock_or_another_modules_private_names() -> None:
    for path in sorted((PACKAGE / "adapters" / "http").glob("*.py")):
        tree = ast.parse(path.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name):
                assert (node.value.id, node.attr) not in WALL_CLOCK, (
                    f"{path.name} reads the wall clock; take ClockDep"
                )
            if isinstance(node, ast.ImportFrom) and (node.module or "").startswith("kingsturn"):
                private = [
                    name
                    for name in (alias.name for alias in node.names)
                    if name.startswith("_") and not name.startswith("__")
                ]
                assert private == [], f"{path.name} imports {private} from {node.module}"


FILE_READING_MODULES = {"importlib", "pathlib", "io", "os", "shutil", "tempfile"}
"""Top-level modules that reach the file system; the domain imports none of them."""
FILE_READING_CALLS = {"open", "read_text", "read_bytes", "write_text", "write_bytes"}


def test_the_domain_performs_no_file_io() -> None:
    """The domain has no I/O (ADR-0002): data such as the Opening book is loaded at the edge."""
    for path in sorted((PACKAGE / "domain").rglob("*.py")):
        name = path.relative_to(PACKAGE).as_posix()
        offending = sorted(
            m for m in imported_modules(path) if m.split(".")[0] in FILE_READING_MODULES
        )
        assert offending == [], f"{name} imports {offending}"
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if not isinstance(node, ast.Call):
                continue
            called = node.func
            callee = called.attr if isinstance(called, ast.Attribute) else getattr(called, "id", "")
            assert callee not in FILE_READING_CALLS, f"{name} calls {callee}()"
