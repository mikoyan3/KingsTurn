"""Harness version lineage (#28): which version a new one was made from, and why.

Expand-only (ADR-0018): both columns are nullable, so the previous release still inserts Harness
versions. The two seeded versions get their notes here; ``native-bare-v2`` was made from
``native-bare-v1``.

Revision ID: 0013
Revises: 0012
Create Date: 2026-12-07
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

V1 = "00000000-0000-4000-8000-000000000101"
V2 = "00000000-0000-4000-8000-000000000102"
V1_NOTE = "The first Harness version (Slice 1)."
V2_NOTE = (
    "Raised the Illegal move attempt limit from 3 to 5, and the system prompt with it, "
    "for the baseline."
)


def upgrade() -> None:
    op.add_column(
        "harness_versions",
        sa.Column("based_on_id", sa.Uuid(), sa.ForeignKey("harness_versions.id"), nullable=True),
    )
    op.add_column("harness_versions", sa.Column("change_note", sa.Text(), nullable=True))
    versions = sa.table(
        "harness_versions",
        sa.column("id", sa.Uuid()),
        sa.column("based_on_id", sa.Uuid()),
        sa.column("change_note", sa.Text()),
    )
    op.execute(versions.update().where(versions.c.id == V1).values(change_note=V1_NOTE))
    op.execute(
        versions.update().where(versions.c.id == V2).values(change_note=V2_NOTE, based_on_id=V1)
    )


def downgrade() -> None:
    op.drop_column("harness_versions", "change_note")
    op.drop_column("harness_versions", "based_on_id")
