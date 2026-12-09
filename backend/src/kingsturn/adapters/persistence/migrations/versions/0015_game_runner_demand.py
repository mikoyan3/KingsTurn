"""The Game runner job's trigger (#35, ADR-0034): when Azure should start a runner, and its pause.

Expand-only (ADR-0018): a nullable column and a view, which the previous release never reads.

``game_runner_demand`` has one row. ``wanted`` is 1 when a Game is queued and the queue is neither
stopped nor paused, and also while a Game is running: the scaler starts no second execution while
one is alive, so a running Game only leads to a start when its runner died, and that start sweeps
it. The rule lives in a view, not in the job's settings, so it is versioned and tested here.

Revision ID: 0015
Revises: 0014
Create Date: 2026-12-09
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0015"
down_revision: str | None = "0014"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "queue_control",
        sa.Column("runner_paused_until", sa.DateTime(timezone=True), nullable=True),
    )
    op.execute(
        """
        CREATE VIEW game_runner_demand AS
        SELECT CASE
            WHEN EXISTS (SELECT 1 FROM games WHERE status = 'running') THEN 1
            WHEN EXISTS (
                SELECT 1 FROM queue_control
                WHERE stop_requested OR runner_paused_until > now()
            ) THEN 0
            WHEN EXISTS (SELECT 1 FROM games WHERE status = 'queued') THEN 1
            ELSE 0
        END AS wanted
        """
    )


def downgrade() -> None:
    op.execute("DROP VIEW game_runner_demand")
    op.drop_column("queue_control", "runner_paused_until")
