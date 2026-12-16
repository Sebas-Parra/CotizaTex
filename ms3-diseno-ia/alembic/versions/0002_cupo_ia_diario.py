"""RNF-08: cupo global diario de generaciones con IA.

Revision ID: 0002
Revises: 0001
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "cupo_ia_diario",
        sa.Column("fecha", sa.Date(), primary_key=True),
        sa.Column("usados", sa.Integer(), nullable=False, server_default="0"),
        sa.CheckConstraint("usados >= 0", name="cupo_ia_diario_usados_no_negativo"),
    )


def downgrade() -> None:
    op.drop_table("cupo_ia_diario")
