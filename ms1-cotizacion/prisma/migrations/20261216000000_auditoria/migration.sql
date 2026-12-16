-- Política de seguridad n.º 9: bitácora de acciones sensibles (cambios de precios,
-- envío/aceptación de cotizaciones, pagos y cambios de estado de pedidos).
CREATE TABLE "auditoria" (
    "id_auditoria" SERIAL NOT NULL,
    "fecha" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_usuario" UUID,
    "rol" VARCHAR(20) NOT NULL,
    "accion" VARCHAR(40) NOT NULL,
    "recurso" VARCHAR(30) NOT NULL,
    "id_recurso" VARCHAR(40),
    "detalle" JSONB,

    CONSTRAINT "auditoria_pkey" PRIMARY KEY ("id_auditoria")
);

CREATE INDEX "auditoria_fecha_idx" ON "auditoria"("fecha");
CREATE INDEX "auditoria_id_recurso_idx" ON "auditoria"("id_recurso");
