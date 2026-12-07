"""Evaluation sets of finished Games and their judged Moves (#125).

Expand-only (ADR-0018): two new tables, nothing existing is changed, so the previous release keeps
working against the new schema.

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-07
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "evaluations",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("game_id", sa.Uuid(), sa.ForeignKey("games.id"), nullable=False),
        sa.Column("engine", sa.String(100), nullable=False),
        sa.Column("nodes", sa.BigInteger(), nullable=False),
        sa.Column("hash_mb", sa.Integer(), nullable=False),
        sa.Column("threads", sa.Integer(), nullable=False),
        sa.Column("multipv", sa.Integer(), nullable=False),
        sa.Column("metric_definitions_version", sa.String(16), nullable=False),
        sa.Column("evaluated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_evaluations_game_id", "evaluations", ["game_id"])
    op.create_table(
        "move_evaluations",
        sa.Column("evaluation_id", sa.Uuid(), sa.ForeignKey("evaluations.id"), primary_key=True),
        sa.Column("ply", sa.Integer(), primary_key=True),
        sa.Column("color", sa.String(5), nullable=False),
        sa.Column("move_uci", sa.String(5), nullable=False),
        sa.Column("best_move_uci", sa.String(5), nullable=False),
        sa.Column("best_centipawns", sa.Integer(), nullable=True),
        sa.Column("best_mate", sa.Integer(), nullable=True),
        sa.Column("second_move_uci", sa.String(5), nullable=True),
        sa.Column("second_centipawns", sa.Integer(), nullable=True),
        sa.Column("second_mate", sa.Integer(), nullable=True),
        sa.Column("after_centipawns", sa.Integer(), nullable=True),
        sa.Column("after_mate", sa.Integer(), nullable=True),
        sa.Column("move_class", sa.String(16), nullable=False),
        sa.Column("winning_chances_before", sa.Float(), nullable=False),
        sa.Column("winning_chances_after", sa.Float(), nullable=False),
        sa.Column("loss", sa.Float(), nullable=False),
        sa.Column("centipawn_loss", sa.Integer(), nullable=False),
        sa.Column("accuracy", sa.Float(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("move_evaluations")
    op.drop_index("ix_evaluations_game_id", table_name="evaluations")
    op.drop_table("evaluations")
