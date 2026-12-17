ALTER TABLE "cotizacion"."pago"
  ADD COLUMN IF NOT EXISTS "estado" VARCHAR(15) NOT NULL DEFAULT 'VERIFICADO',
  ADD COLUMN IF NOT EXISTS "referencia" VARCHAR(80);

CREATE TABLE IF NOT EXISTS "cotizacion"."configuracion_pago" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "banco" VARCHAR(80) NOT NULL,
  "titular" VARCHAR(120) NOT NULL,
  "numero_cuenta" VARCHAR(50) NOT NULL,
  "tipo_cuenta" VARCHAR(40) NOT NULL,
  "url_base_qr" VARCHAR(200),
  "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "configuracion_pago_pkey" PRIMARY KEY ("id")
);

INSERT INTO "cotizacion"."configuracion_pago" ("id", "banco", "titular", "numero_cuenta", "tipo_cuenta")
VALUES (1, 'Deuna · Banco Pichincha', 'CotizaTex Ecuador', '0999999999', 'Cuenta Deuna / Ahorros')
ON CONFLICT ("id") DO NOTHING;
