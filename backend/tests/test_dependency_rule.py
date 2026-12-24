"""The dependency rule (CLAUDE.md rule 4), read from the import graph.

The domain imports only itself, the standard library and python-chess: nothing from the application,
the adapters or any SDK. The application imports only the domain, itself (its ports included), the
standard library, anyio (ADR-0015) and python-chess (#163). Relative imports are resolved first.

The HTTP adapter reaches persistence only through application ports (#106). It imports no
persistence table types and no SQL repository; it is given its repositories, clock and Model
client by ``main.py``, through the typed ``Depends`` providers of ``adapters/http/dependencies.py``
(#150).

The application layer imports no ``asyncio`` (#149, ADR-0015): it is written against anyio, and
asyncio is allowed only at the hosting edge (the lifespan's background task in ``main.py``) and
inside the python-chess engine adapter.

The domain performs no file I/O (ADR-0002, #168): data such as the Opening book is read at the edge.
"""

import ast
import sys
from collections.abc import Callable
from pathlib import Path

import kingsturn

PACKAGE = Path(kingsturn.__file__).parent
# Rows and SQL repositories. The health endpoint's status types live in ``database`` and stay.
FORBIDDEN_FOR_HTTP = (
    "kingsturn.adapters.persistence.tables",
    "kingsturn.adapters.persistence.repositories",
)


def containing_package(path: Path) -> list[str]:
    """The dotted package a ``kingsturn`` source file belongs to, as parts."""
    parts = ["kingsturn", *path.relative_to(PACKAGE).with_suffix("").parts]
    return parts[:-1]


def source_files(directory: str) -> list[Path]:
    """Every source file of ``kingsturn/<directory>``; none would let a rule pass unchecked."""
    files = sorted((PACKAGE / directory).rglob("*.py"))
    assert files, f"no source files under {directory}"
    return files


def imported_modules(path: Path) -> set[str]:
    """Every module ``path`` imports, with relative imports resolved to absolute names.

    A name taken from a module is listed as ``module.name`` too, since it may be a submodule.
    """
    tree = ast.parse(path.read_text(encoding="utf-8"))
    modules: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.level > 0:
            package = containing_package(path)
            base = package[: len(package) - (node.level - 1)]
            source = ".".join([*base, node.module]) if node.module else ".".join(base)
            modules.update(f"{source}.{alias.name}" for alias in node.names)
            if node.module:
                modules.add(source)
        elif isinstance(node, ast.ImportFrom) and node.module:
            modules.add(node.module)
            modules.update(f"{node.module}.{alias.name}" for alias in node.names)
        elif isinstance(node, ast.Import):
            modules.update(alias.name for alias in node.names)
    return modules


def test_the_http_adapter_imports_no_persistence_rows_or_repositories() -> None:
    for path in source_files("adapters/http"):
        offending = sorted(m for m in imported_modules(path) if m.startswith(FORBIDDEN_FOR_HTTP))
        assert offending == [], f"{path.name} imports {offending}"


def test_the_application_layer_imports_no_asyncio() -> None:
    """Application code is written against anyio (ADR-0015); asyncio stays at the edges."""
    for path in source_files("application"):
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
    for path in source_files("adapters/http"):
        if path.name == HTTP_PROVIDERS:
            continue
        assert ".state" not in path.read_text(encoding="utf-8"), f"{path.name} reads app.state"


def test_no_http_module_reads_the_wall_clock() -> None:
    # Private imports, which this test also checked for the HTTP adapter (#150), are checked for
    # every module by ``test_no_module_imports_another_modules_private_names`` (#167).
    for path in source_files("adapters/http"):
        tree = ast.parse(path.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name):
                assert (node.value.id, node.attr) not in WALL_CLOCK, (
                    f"{path.name} reads the wall clock; take ClockDep"
                )


def _is_private(name: str) -> bool:
    """A ``_private`` name or module; a ``__dunder__`` one (``__main__``) is not."""
    return name.startswith("_") and not name.startswith("__")


def test_no_module_imports_another_modules_private_names() -> None:
    """ARCH-1 for Python (ADR-0033): a module is used through its public names only."""
    offending: list[str] = []
    for path in source_files("."):
        where = path.relative_to(PACKAGE).as_posix()
        tree = ast.parse(path.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):  # ``import kingsturn.domain._helpers``
                offending.extend(
                    f"{where}:{node.lineno} imports {alias.name}"
                    for alias in node.names
                    if alias.name.startswith("kingsturn")
                    and any(_is_private(part) for part in alias.name.split("."))
                )
                continue
            if not isinstance(node, ast.ImportFrom):
                continue
            source = node.module or ""
            if node.level == 0 and not source.startswith("kingsturn"):
                continue  # another package's names are its own business
            private = [alias.name for alias in node.names if _is_private(alias.name)]
            private += [part for part in source.split(".") if _is_private(part)]
            if private:
                offending.append(f"{where}:{node.lineno} imports {private} from {source or '.'}")
    assert offending == [], "\n".join(offending)


CHESS_LIBRARY = "chess"
"""python-chess: the rules of chess are the domain's own vocabulary, so it may import them."""


def top_level(module: str) -> str:
    return module.split(".")[0]


def is_standard_library(module: str) -> bool:
    return top_level(module) in sys.stdlib_module_names


def is_within(module: str, package: str) -> bool:
    return module == package or module.startswith(package + ".")


def layer_violations(layer: str, is_allowed: Callable[[str], bool]) -> list[str]:
    """Every ``<file> imports <module>`` in ``kingsturn.<layer>`` that ``is_allowed`` refuses."""
    return [
        f"{path.relative_to(PACKAGE).as_posix()} imports {module}"
        for path in source_files(layer)
        for module in sorted(imported_modules(path))
        if not is_allowed(module)
    ]


def test_the_domain_imports_only_itself_the_standard_library_and_python_chess() -> None:
    """CLAUDE.md rule 4: nothing from the application, the adapters or any SDK."""

    def is_allowed(module: str) -> bool:
        return (
            is_within(module, "kingsturn.domain")
            or is_standard_library(module)
            or top_level(module) == CHESS_LIBRARY
        )

    violations = layer_violations("domain", is_allowed)
    assert violations == [], "\n".join(violations)


ASYNC_LIBRARY = "anyio"
"""ADR-0015: application code is written against anyio (asyncio is refused by its own test)."""


def test_the_application_imports_only_the_domain_its_own_ports_and_anyio() -> None:
    """CLAUDE.md rule 4: no adapter, no ``main``/``config``, no SDK such as Pydantic or httpx.

    python-chess is allowed as in the domain: the application works with the domain's boards.
    """

    def is_allowed(module: str) -> bool:
        return (
            is_within(module, "kingsturn.domain")
            or is_within(module, "kingsturn.application")
            or is_standard_library(module)
            or top_level(module) in {CHESS_LIBRARY, ASYNC_LIBRARY}
        )

    violations = layer_violations("application", is_allowed)
    assert violations == [], "\n".join(violations)


FILE_READING_MODULES = {"importlib", "pathlib", "io", "os", "shutil", "tempfile"}
"""Top-level modules that reach the file system; the domain imports none of them."""
FILE_READING_CALLS = {"open", "read_text", "read_bytes", "write_text", "write_bytes"}


def test_the_domain_performs_no_file_io() -> None:
    """The domain has no I/O (ADR-0002): data such as the Opening book is loaded at the edge."""
    for path in source_files("domain"):
        name = path.relative_to(PACKAGE).as_posix()
        offending = sorted(
            m for m in imported_modules(path) if top_level(m) in FILE_READING_MODULES
        )
        assert offending == [], f"{name} imports {offending}"
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if not isinstance(node, ast.Call):
                continue
            called = node.func
            callee = called.attr if isinstance(called, ast.Attribute) else getattr(called, "id", "")
            assert callee not in FILE_READING_CALLS, f"{name} calls {callee}()"
