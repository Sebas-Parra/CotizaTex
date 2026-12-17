"""Galería de imágenes del pedido (imagen_pedido) y rotación del diseño (diseno_prenda.rotacion_grados).

Idempotente: las bases que ya arrancaron con la versión que creaba estos objetos al iniciar MS3
no fallan al aplicar la migración.

Revision ID: 0003
Revises: 0002
"""

from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE diseno_prenda ADD COLUMN IF NOT EXISTS rotacion_grados INTEGER NOT NULL DEFAULT 0")
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS imagen_pedido (
            id_imagen UUID PRIMARY KEY,
            id_pedido UUID NOT NULL,
            origen VARCHAR(10) NOT NULL,
            etiqueta VARCHAR(200) NOT NULL,
            url_archivo VARCHAR(300) NOT NULL,
            ancho_px INTEGER NOT NULL,
            alto_px INTEGER NOT NULL,
            fondo_removido BOOLEAN NOT NULL DEFAULT FALSE,
            fecha_carga TIMESTAMPTZ NOT NULL DEFAULT now()
        )
        """
    )
    op.execute("CREATE INDEX IF NOT EXISTS ix_imagen_pedido_id_pedido ON imagen_pedido (id_pedido)")


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS imagen_pedido")
    op.execute("ALTER TABLE diseno_prenda DROP COLUMN IF EXISTS rotacion_grados")
