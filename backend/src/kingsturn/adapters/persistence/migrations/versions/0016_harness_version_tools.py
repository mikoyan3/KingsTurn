"""The Tools of a Harness version as a list (#220, ADR-0036).

Expand-only (ADR-0018): a nullable column, filled for every stored version from its Tool set, whose
name is kept. The previous release neither reads nor writes it. A version that release adds during
the rollout has no list, and is read with the Tools of its Tool set.

The Tool sets are written out here, not imported: a migration must not change when the code does.

Revision ID: 0016
Revises: 0015
Create Date: 2026-12-12
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import ARRAY

revision: str = "0016"
down_revision: str | None = "0015"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_CORE = ["submit_move"]
_OBSERVE = [*_CORE, "get_board", "get_legal_moves", "get_move_history", "get_game_state"]
_CALCULATE = [*_OBSERVE, "try_move", "get_square_info"]
_LAYERS = {
    "": [],
    "+memory": ["write_note"],
    "+book": ["lookup_opening"],
    "+memory+book": ["write_note", "lookup_opening"],
}


def upgrade() -> None:
    op.add_column("harness_versions", sa.Column("tools", ARRAY(sa.Text()), nullable=True))
    versions = sa.table(
        "harness_versions", sa.column("tool_set", sa.String), sa.column("tools", ARRAY(sa.Text()))
    )
    for base, tools in (("bare", _CORE), ("observe", _OBSERVE), ("calculate", _CALCULATE)):
        for suffix, layer in _LAYERS.items():
            op.execute(
                versions.update()
                .where(versions.c.tool_set == f"{base}{suffix}")
                .values(tools=[*tools, *layer])
            )


def downgrade() -> None:
    op.drop_column("harness_versions", "tools")
