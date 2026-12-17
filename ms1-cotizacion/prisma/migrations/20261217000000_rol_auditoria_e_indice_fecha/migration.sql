-- Roles combinados (p. ej. "ADMIN,PRODUCCION") no caben en 20 caracteres.
ALTER TABLE "auditoria" ALTER COLUMN "rol" TYPE VARCHAR(60);

-- Reportes de ventas y KPIs del mes filtran por fecha de creación.
CREATE INDEX "pedido_fecha_creacion_idx" ON "pedido"("fecha_creacion");
