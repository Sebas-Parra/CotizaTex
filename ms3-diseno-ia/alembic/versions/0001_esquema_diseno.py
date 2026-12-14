"""Esquema diseno inicial (diseno_prenda, generacion_ia, cupo_ia_pedido).

Revision ID: 0001
Revises:
"""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "diseno_prenda",
        sa.Column("id_diseno", sa.Uuid(), primary_key=True),
        sa.Column("id_detalle", sa.Uuid(), nullable=False, index=True),
        sa.Column("id_pedido", sa.Uuid(), nullable=False, index=True),
        sa.Column("id_zona", sa.Integer(), nullable=False),
        sa.Column("origen_diseno", sa.String(10), nullable=False),
        sa.Column("url_archivo", sa.String(300), nullable=False),
        sa.Column("resolucion_dpi", sa.Integer(), nullable=False),
        sa.Column("ancho_px", sa.Integer(), nullable=False),
        sa.Column("alto_px", sa.Integer(), nullable=False),
        sa.Column("coordenada_x", sa.Numeric(6, 2), nullable=True),
        sa.Column("coordenada_y", sa.Numeric(6, 2), nullable=True),
        sa.Column("ancho_impresion_cm", sa.Numeric(5, 2), nullable=False),
        sa.Column("fondo_removido", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("fecha_carga", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("origen_diseno IN ('SUBIDO','IA')", name="ck_diseno_origen"),
        sa.CheckConstraint("ancho_impresion_cm BETWEEN 10 AND 30", name="ck_diseno_ancho"),
    )
    op.create_table(
        "generacion_ia",
        sa.Column("id_generacion", sa.Uuid(), primary_key=True),
        sa.Column("id_pedido", sa.Uuid(), nullable=False, index=True),
        sa.Column("prompt_texto", sa.Text(), nullable=False),
        sa.Column("estado_api", sa.String(12), nullable=False),
        sa.Column("fecha_generacion", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("url_resultado", sa.String(300), nullable=True),
        sa.CheckConstraint("estado_api IN ('PENDIENTE','COMPLETADA','FALLIDA')", name="ck_generacion_estado"),
    )
    op.create_table(
        "cupo_ia_pedido",
        sa.Column("id_pedido", sa.Uuid(), primary_key=True),
        sa.Column("usados", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("en_curso", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("bloqueado_en", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("usados >= 0 AND usados <= 5", name="ck_cupo_rango"),
    )


def downgrade() -> None:
    op.drop_table("cupo_ia_pedido")
    op.drop_table("generacion_ia")
    op.drop_table("diseno_prenda")
