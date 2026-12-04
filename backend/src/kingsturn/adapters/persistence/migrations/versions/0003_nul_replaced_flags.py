"""Flag rows whose text had NUL characters replaced before storage (#56, ADR-0017).

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-04
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = ("model_calls", "tool_calls", "infrastructure_events")


def upgrade() -> None:
    for table in TABLES:
        op.add_column(
            table,
            sa.Column("nul_replaced", sa.Boolean(), nullable=False, server_default=sa.false()),
        )


def downgrade() -> None:
    for table in TABLES:
        op.drop_column(table, "nul_replaced")
