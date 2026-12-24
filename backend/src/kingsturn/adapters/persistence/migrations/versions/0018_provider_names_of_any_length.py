"""Store a tool call's name and id and a finish reason of any length (#354).

They come from the Model or its Provider, and nothing bounds them. A longer one failed the insert,
so the whole Turn was lost and the Game aborted.

Expand-only (ADR-0018): PostgreSQL widens ``varchar`` to ``text`` without rewriting the table, and
the previous release reads and writes the wider columns as before. The downgrade fails, and changes
nothing, once a longer value is stored: cutting it would falsify a Turn trace.

Revision ID: 0018
Revises: 0017
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0018"
down_revision: str | None = "0017"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column("tool_calls", "call_id", type_=sa.Text(), existing_type=sa.String(200))
    op.alter_column("tool_calls", "name", type_=sa.Text(), existing_type=sa.String(200))
    op.alter_column("model_calls", "finish_reason", type_=sa.Text(), existing_type=sa.String(32))


def downgrade() -> None:
    op.alter_column("model_calls", "finish_reason", type_=sa.String(32), existing_type=sa.Text())
    op.alter_column("tool_calls", "name", type_=sa.String(200), existing_type=sa.Text())
    op.alter_column("tool_calls", "call_id", type_=sa.String(200), existing_type=sa.Text())
