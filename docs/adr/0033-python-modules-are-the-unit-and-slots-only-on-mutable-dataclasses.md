# 0033. In Python a module is the unit of ARCH-1, and `slots=True` is required only on mutable dataclasses

- **Status:** Accepted
- **Date:** 2026-12-09
- **Issue / PR:** #167 (spec #146; audit 2026-12, findings ARCH-1 and PY-5 "noted, consistency wins")

## Context

The 2026-12 standards audit found two MUST rules of `CODING_STANDARDS.md` that the whole backend
departs from in the same way, so it recorded them as decisions for the owner instead of defects:

- **ARCH-1** says callers import from a module's entry point (`index.ts` / `__init__.py`). The backend
  imports modules directly (`from kingsturn.domain.chess_rules import game_outcome`, 266 such
  imports), and its package `__init__.py` files hold only docstrings.
- **PY-5** says internal value objects are `@dataclass(frozen=True, slots=True)`. None of the 75
  dataclasses sets `slots=True`; 73 are frozen, 2 are mutable records.

What the two rules are for is already true elsewhere: the dependency-rule test (#163) guards the
layer boundaries with allow-lists, each module keeps its internals `_private`, and `frozen=True` makes
an assignment to a value object an error.

## Decision

1. **ARCH-1 in Python: the module is the unit.** A caller imports a module's public names, never its
   `_private` ones; `test_no_module_imports_another_modules_private_names` checks every module in
   `src`. A package exists only to split one module that grew too big, and then its `__init__.py` is
   that module's entry point (`adapters/persistence/repositories/`, #165). Packages are not
   re-export barrels. The TypeScript side keeps feature entry points (`index.ts`, #155).
2. **PY-5: `frozen=True` for value objects; `slots=True` on mutable dataclasses.** A record filled in
   step by step (`TurnRecord`, the Model check's `CheckResult`) sets `slots=True`, so a misspelt
   field is an error; on frozen dataclasses `slots` is optional.

No refactor follows: the two mutable dataclasses got `slots=True` with this decision, and the import
style the code has is the style the rule now states.

## Alternatives rejected

- **Re-export each layer through its `__init__.py`** (`from kingsturn.domain import game_outcome`).
  Barrels invite import cycles between modules of a layer, give every name two import paths, and hide
  which module a rule lives in, which the architecture map and the thesis cite. The boundary they
  would add is already enforced, more strictly, by the dependency-rule test.
- **`slots=True` on all 75 dataclasses.** No measurable gain: a few hundred objects per Game, next to
  Model calls of seconds; frozen already refuses a misspelt assignment. It costs a wide diff with no
  behaviour to test, and `slots=True` rebuilds the class, which breaks zero-argument `super()` and
  `functools.cached_property` in it.
- **Leave the rules as written and the code as it is.** Two MUST rules that the code breaks by design
  teach readers (and agents working tickets) to ignore MUST rules.

## Consequences

- `CODING_STANDARDS.md` ARCH-1 and PY-5 say what the code does.
- A new import of another module's `_private` name fails CI anywhere in `src`, not only in the HTTP
  adapter (#150).
- A new mutable dataclass needs `slots=True`; review catches it (no tool checks it).
