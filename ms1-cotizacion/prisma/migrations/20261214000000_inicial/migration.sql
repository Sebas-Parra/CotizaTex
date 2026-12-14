-- CreateTable
CREATE TABLE "prenda" (
    "id_prenda" SERIAL NOT NULL,
    "nombre_prenda" VARCHAR(100) NOT NULL,
    "precio_base" DECIMAL(10,2) NOT NULL,
    "estado" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "prenda_pkey" PRIMARY KEY ("id_prenda")
);

-- CreateTable
CREATE TABLE "zona_impresion" (
    "id_zona" SERIAL NOT NULL,
    "nombre_zona" VARCHAR(50) NOT NULL,
    "recargo_precio" DECIMAL(10,2) NOT NULL,
    "estado" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "zona_impresion_pkey" PRIMARY KEY ("id_zona")
);

-- CreateTable
CREATE TABLE "escala_descuento" (
    "id_escala" SERIAL NOT NULL,
    "cantidad_minima" INTEGER NOT NULL,
    "cantidad_maxima" INTEGER NOT NULL,
    "porcentaje" DECIMAL(5,2) NOT NULL,
    "estado" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "escala_descuento_pkey" PRIMARY KEY ("id_escala")
);

-- CreateTable
CREATE TABLE "estado_pedido" (
    "id_estado" INTEGER NOT NULL,
    "nombre_estado" VARCHAR(30) NOT NULL,

    CONSTRAINT "estado_pedido_pkey" PRIMARY KEY ("id_estado")
);

-- CreateTable
CREATE TABLE "pedido" (
    "id_pedido" UUID NOT NULL,
    "id_cliente" UUID NOT NULL,
    "id_estado" INTEGER NOT NULL,
    "fecha_creacion" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "subtotal" DECIMAL(10,2) NOT NULL,
    "descuento_aplicado" DECIMAL(10,2) NOT NULL,
    "iva" DECIMAL(10,2) NOT NULL,
    "total" DECIMAL(10,2) NOT NULL,
    "anticipo_pagado" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "saldo_pagado" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "fecha_envio" TIMESTAMPTZ(6),
    "fecha_vencimiento" TIMESTAMPTZ(6),

    CONSTRAINT "pedido_pkey" PRIMARY KEY ("id_pedido")
);

-- CreateTable
CREATE TABLE "detalle_pedido" (
    "id_detalle" UUID NOT NULL,
    "id_pedido" UUID NOT NULL,
    "id_prenda" INTEGER NOT NULL,
    "color" VARCHAR(30) NOT NULL,
    "talla" VARCHAR(5) NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "precio_unitario" DECIMAL(10,2) NOT NULL,
    "subtotal_linea" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "detalle_pedido_pkey" PRIMARY KEY ("id_detalle")
);

-- CreateTable
CREATE TABLE "detalle_zona" (
    "id_detalle" UUID NOT NULL,
    "id_zona" INTEGER NOT NULL,

    CONSTRAINT "detalle_zona_pkey" PRIMARY KEY ("id_detalle","id_zona")
);

-- CreateTable
CREATE TABLE "pago" (
    "id_pago" UUID NOT NULL,
    "id_pedido" UUID NOT NULL,
    "tipo" VARCHAR(10) NOT NULL,
    "monto" DECIMAL(10,2) NOT NULL,
    "medio" VARCHAR(15) NOT NULL,
    "fecha" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pago_pkey" PRIMARY KEY ("id_pago")
);

-- CreateIndex
CREATE UNIQUE INDEX "prenda_nombre_prenda_key" ON "prenda"("nombre_prenda");

-- CreateIndex
CREATE UNIQUE INDEX "zona_impresion_nombre_zona_key" ON "zona_impresion"("nombre_zona");

-- CreateIndex
CREATE UNIQUE INDEX "estado_pedido_nombre_estado_key" ON "estado_pedido"("nombre_estado");

-- CreateIndex
CREATE INDEX "pedido_id_cliente_idx" ON "pedido"("id_cliente");

-- CreateIndex
CREATE INDEX "pedido_id_estado_idx" ON "pedido"("id_estado");

-- CreateIndex
CREATE INDEX "detalle_pedido_id_pedido_idx" ON "detalle_pedido"("id_pedido");

-- CreateIndex
CREATE INDEX "pago_id_pedido_idx" ON "pago"("id_pedido");

-- AddForeignKey
ALTER TABLE "pedido" ADD CONSTRAINT "pedido_id_estado_fkey" FOREIGN KEY ("id_estado") REFERENCES "estado_pedido"("id_estado") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalle_pedido" ADD CONSTRAINT "detalle_pedido_id_pedido_fkey" FOREIGN KEY ("id_pedido") REFERENCES "pedido"("id_pedido") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalle_pedido" ADD CONSTRAINT "detalle_pedido_id_prenda_fkey" FOREIGN KEY ("id_prenda") REFERENCES "prenda"("id_prenda") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalle_zona" ADD CONSTRAINT "detalle_zona_id_detalle_fkey" FOREIGN KEY ("id_detalle") REFERENCES "detalle_pedido"("id_detalle") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalle_zona" ADD CONSTRAINT "detalle_zona_id_zona_fkey" FOREIGN KEY ("id_zona") REFERENCES "zona_impresion"("id_zona") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pago" ADD CONSTRAINT "pago_id_pedido_fkey" FOREIGN KEY ("id_pedido") REFERENCES "pedido"("id_pedido") ON DELETE CASCADE ON UPDATE CASCADE;


-- Reglas de integridad adicionales
ALTER TABLE "detalle_pedido" ADD CONSTRAINT "detalle_cantidad_positiva" CHECK ("cantidad" >= 1);
ALTER TABLE "pago" ADD CONSTRAINT "pago_tipo_valido" CHECK ("tipo" IN ('ANTICIPO','SALDO'));
ALTER TABLE "pago" ADD CONSTRAINT "pago_medio_valido" CHECK ("medio" IN ('TRANSFERENCIA','EFECTIVO'));
ALTER TABLE "pago" ADD CONSTRAINT "pago_monto_positivo" CHECK ("monto" > 0);
ALTER TABLE "escala_descuento" ADD CONSTRAINT "escala_rango_valido" CHECK ("cantidad_minima" >= 1 AND "cantidad_maxima" >= "cantidad_minima");
