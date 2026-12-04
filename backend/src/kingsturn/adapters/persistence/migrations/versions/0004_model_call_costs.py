"""Record what each model call cost and which Price table version priced it (#67).

Expand-only (ADR-0018): two nullable columns, so the previous release keeps working against the new
schema and old rows simply have no cost.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-04
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("model_calls", sa.Column("cost_usd", sa.Numeric(18, 10), nullable=True))
    op.add_column("model_calls", sa.Column("price_table_version", sa.String(32), nullable=True))


def downgrade() -> None:
    op.drop_column("model_calls", "price_table_version")
    op.drop_column("model_calls", "cost_usd")
