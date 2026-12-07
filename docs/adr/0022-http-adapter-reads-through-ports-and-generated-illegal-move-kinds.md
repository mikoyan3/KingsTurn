# 0022. The HTTP adapter reads through the application ports, and the Illegal move kind docs are generated

- **Status:** Accepted
- **Date:** 2026-12-07
- **Issue / PR:** #106 (spec #91)

## Context

ADR-0021 made the Game read model the one read shape for a Game. Two things in the HTTP adapter still
reached past the application. The Experiment listing and the Agent lookups used the SQL repository
and database rows directly, and the Agent and Harness version responses read row columns. And the
Illegal move kind list in the API docs was written by hand: ADR-0021 kept it that way on the grounds
that generating it would change the served OpenAPI text.

Measured on `main`: pydantic does not place attribute docstrings in the OpenAPI document, so the
hand-written list was not in it at all. The Illegal move kind property had no `description` there. Any
description therefore adds exactly one key, and nothing else in the document moves.

## Decision

- The configuration port (`ConfigurationRepository`) lists Experiments with `list_experiments()`, which
  returns `ExperimentReadModel` values (`application/ports/games.py`): the Experiment's id and name and
  its Agents as domain values, each with its domain Harness version. The Postgres adapter maps the rows
  once, in `repositories.py`.
- The HTTP adapter gets both repositories from `app.state` (built in `main.py`), the same way it already
  gets the Game repository. It builds no repository and imports no persistence table or SQL repository;
  `tests/test_dependency_rule.py` holds that line.
- The Illegal move kind field's OpenAPI description is generated from the `IllegalMoveKind` enumeration.
  Its wording is the one the hand-written docstring had. The one annotation the list needs, that a move
  already played takes precedence, is a small mapping in the HTTP adapter, so the served text is identical
  to the old docstring and the list of values is the enumeration's.

This supersedes the last consequence of ADR-0021 (the Illegal move kind list stays hand-written).

## Alternatives considered

| Option | Why not |
| --- | --- |
| Keep the list hand-written, with a test that compares it to the enumeration | A second copy kept in step by a test. The spec asks for the list to be generated, so that it cannot drift. |
| Put the annotations for each kind on the domain enumeration | Python enum members have no per-member docs; a mapping in the domain would also be API wording in the domain. |
| Keep the repositories on the HTTP adapter and only move the listing | The adapter would keep a second path to the database, and the dependency rule would still depend on review. |

## Consequences

- The OpenAPI document gains one `description` on the Illegal move kind property. Nothing else changes; the
  diff is in the PR and the journal entry of 2026-12-07.
- A new Illegal move kind appears in the API docs without a code change in the HTTP adapter. Its
  explanation, if it needs one, is added to the mapping there.
- The pinned text in `tests/test_openapi_illegal_move_kind.py` changes deliberately when the enumeration
  changes, so a new kind is seen in review.
