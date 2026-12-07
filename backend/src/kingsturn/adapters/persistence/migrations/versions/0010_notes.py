"""Notes on Turns: the Note a Turn was shown and the Note it left (#23).

Expand-only (ADR-0018): three nullable columns. The previous release writes Turns without them,
which read as Turns with no Note, which they are: that release has no Memory layer.

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-07
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("turns", sa.Column("note_received", sa.Text(), nullable=True))
    op.add_column("turns", sa.Column("note_written", sa.Text(), nullable=True))
    op.add_column("turns", sa.Column("note_truncated", sa.Boolean(), nullable=True))


def downgrade() -> None:
    op.drop_column("turns", "note_truncated")
    op.drop_column("turns", "note_written")
    op.drop_column("turns", "note_received")
