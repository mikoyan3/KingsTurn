"""Whether a Harness version asks for an Explanation, and with which sentence (#222, ADR-0037).

Expand-only (ADR-0018): a nullable column that every stored version leaves NULL, so each keeps its
prompts byte for byte. The previous release neither reads nor writes it; a version it adds during
the rollout asks for no Explanation, as it never did.

Revision ID: 0017
Revises: 0016
Create Date: 2026-12-12
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0017"
down_revision: str | None = "0016"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "harness_versions",
        sa.Column("explanation_sentence_version", sa.Integer(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("harness_versions", "explanation_sentence_version")
