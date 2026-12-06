"""Record whether an accepted SAN move's x/+/# signs contradicted the board (#77).

Expand-only (ADR-0018): one nullable column, so the previous release keeps working against the new
schema. Rows recorded before this migration keep NULL: they are neither backfilled nor rewritten.

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-06
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("tool_calls", sa.Column("notation_mismatch", sa.Boolean(), nullable=True))


def downgrade() -> None:
    op.drop_column("tool_calls", "notation_mismatch")
