"""The migrations build exactly the schema the ORM tables describe, and each one can be undone.

The stairway test walks every revision: upgrade to it, downgrade one step, upgrade again. It
catches a ``downgrade()`` that does not undo its ``upgrade()`` (the re-upgrade then fails on what
was left behind), which matters for rolling back a bad release (ADR-0018).
"""

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import Engine, create_engine, inspect, text

from kingsturn.adapters.persistence import tables  # noqa: F401 - registers the tables
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.migrations import (
    alembic_config,
    current_revision,
    upgrade_to,
)
from kingsturn.adapters.persistence.orm import Base
from kingsturn.adapters.persistence.repositories import SqlConfigurationRepository


def revisions() -> list[str]:
    """Every migration revision shipped with the code, oldest first."""
    script = ScriptDirectory.from_config(alembic_config())
    return [rev.revision for rev in reversed(list(script.walk_revisions()))]


def test_migrated_schema_matches_the_orm_tables(database: Database) -> None:
    with database.engine.connect() as connection:
        differences = compare_metadata(MigrationContext.configure(connection), Base.metadata)

    assert differences == []


def test_every_migration_can_be_undone_and_redone(empty_database_url: str) -> None:
    steps = revisions()
    assert steps, "no migrations found"

    for revision in steps:
        upgrade_to(empty_database_url, revision)
        command.downgrade(alembic_config(empty_database_url), "-1")
        upgrade_to(empty_database_url, revision)

    engine = create_engine(empty_database_url)
    with engine.connect() as connection:
        assert current_revision(connection) == steps[-1]
    engine.dispose()


def test_revisions_are_listed_oldest_first() -> None:
    assert revisions()[:4] == ["0001", "0002", "0003", "0004"]


def test_model_call_costs_are_nullable_so_the_previous_release_keeps_working(
    empty_database_url: str,
) -> None:
    upgrade_to(empty_database_url, "0004")

    engine = create_engine(empty_database_url)
    columns = {c["name"]: c for c in inspect(engine).get_columns("model_calls")}
    engine.dispose()
    assert columns["cost_usd"]["nullable"] is True
    assert columns["price_table_version"]["nullable"] is True


def add_version_as_release_0015_does(engine: Engine, name: str, tool_set: str) -> None:
    """Insert a Harness version with the columns of the release before ``tools`` existed (#220)."""
    with engine.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO harness_versions (id, name, system_prompt, turn_message_template, "
                "no_tool_call_reminder, tool_set, tool_call_protocol, max_model_calls, "
                "max_output_tokens, max_illegal_move_attempts, max_malformed_tool_calls, "
                "max_note_chars, created_at) VALUES (gen_random_uuid(), :name, 'S', 'T', 'R', "
                ":tool_set, 'native', 15, 8000, 3, 3, 500, now())"
            ),
            {"name": name, "tool_set": tool_set},
        )


OBSERVE = ("submit_move", "get_board", "get_legal_moves", "get_move_history", "get_game_state")
CALCULATE = (*OBSERVE, "try_move", "get_square_info")
TOOLS_BEFORE_220 = {
    "bare": ("submit_move",),
    "bare+memory": ("submit_move", "write_note"),
    "bare+book": ("submit_move", "lookup_opening"),
    "bare+memory+book": ("submit_move", "write_note", "lookup_opening"),
    "observe": OBSERVE,
    "observe+memory": (*OBSERVE, "write_note"),
    "observe+book": (*OBSERVE, "lookup_opening"),
    "observe+memory+book": (*OBSERVE, "write_note", "lookup_opening"),
    "calculate": CALCULATE,
    "calculate+memory": (*CALCULATE, "write_note"),
    "calculate+book": (*CALCULATE, "lookup_opening"),
    "calculate+memory+book": (*CALCULATE, "write_note", "lookup_opening"),
}


def test_every_stored_version_gets_the_tools_of_its_tool_set_and_keeps_its_name(
    empty_database_url: str,
) -> None:
    upgrade_to(empty_database_url, "0015")
    engine = create_engine(empty_database_url)
    for tool_set in TOOLS_BEFORE_220:
        add_version_as_release_0015_does(engine, tool_set, tool_set)

    upgrade_to(empty_database_url, "0016")

    with engine.connect() as connection:
        rows = connection.execute(text("SELECT name, tool_set, tools FROM harness_versions"))
        stored = {name: (tool_set, tuple(tools)) for name, tool_set, tools in rows}
    engine.dispose()
    assert stored == {name: (name, tools) for name, tools in TOOLS_BEFORE_220.items()}


def test_the_previous_release_can_still_add_a_version_and_this_one_reads_its_tools(
    database: Database,
) -> None:
    add_version_as_release_0015_does(database.engine, "added-during-rollout", "observe+book")

    [entry] = SqlConfigurationRepository(database).list_harness_versions()

    assert entry.version.tool_set == "observe+book"
    assert entry.version.tools == TOOLS_BEFORE_220["observe+book"]
