"""The full record of the Turn in progress, for the stale-Game sweep (#131).

Expand-only (ADR-0018): one nullable column. The previous release writes rows without it, which the
sweep reads as having no record.

Revision ID: 0009
Revises: 0008
Create Date: 2026-12-07
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0009"
down_revision: str | None = "0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("turns_in_progress", sa.Column("turn_record", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("turns_in_progress", "turn_record")
