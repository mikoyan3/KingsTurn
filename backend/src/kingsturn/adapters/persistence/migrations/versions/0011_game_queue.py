"""The Game queue (#26): Opening suite per Experiment, queue order and seed per Game, stop control.

Expand-only (ADR-0018). ``experiments.opening_suite`` has a server default, ``games.queue_number``
is filled by the database (existing rows are numbered on the way in), ``games.seed`` is nullable and
``queue_control`` is a new table. The previous release reads and writes as before; its Games have
no seed and its Experiments use suite ``v1``, the only suite it knew (the standard position).

Revision ID: 0011
Revises: 0010
Create Date: 2026-12-07
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0011"
down_revision: str | None = "0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "experiments",
        sa.Column("opening_suite", sa.String(length=32), server_default="v1", nullable=False),
    )
    op.add_column(
        "games",
        sa.Column("queue_number", sa.BigInteger(), sa.Identity(always=True), nullable=False),
    )
    op.add_column("games", sa.Column("seed", sa.BigInteger(), nullable=True))
    op.create_table(
        "queue_control",
        sa.Column("id", sa.Integer(), autoincrement=False, nullable=False),
        sa.Column("stop_requested", sa.Boolean(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade() -> None:
    op.drop_table("queue_control")
    op.drop_column("games", "seed")
    op.drop_column("games", "queue_number")
    op.drop_column("experiments", "opening_suite")
