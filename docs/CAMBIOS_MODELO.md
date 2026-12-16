# Cambios al modelo de datos (respecto al diagrama E-R original)

Todos los nombres originales del E-R se respetan en la base de datos (snake_case). Esta tabla lista **solo** los
campos y tablas agregados y el motivo.

## MS2 · esquema `auth`

| Tabla | Campo / tabla | Tipo | Motivo |
|---|---|---|---|
| `usuario` | `correo_verificado` | boolean | RF-09 / RF-12: solo pueden iniciar sesión las cuentas con el correo verificado. |
| `token_verificacion` | tabla nueva: `id`, `id_usuario`, `token`, `tipo` (`VERIFICACION` \| `ACTIVACION_ENCARGADO`), `expira_en`, `usado` | — | RF-12 y RF-13: enlaces de un solo uso con validez de 24 h para verificar el correo del cliente y activar la cuenta del encargado. |

## MS1 · esquema `cotizacion`

| Tabla | Campo / tabla | Tipo | Motivo |
|---|---|---|---|
| `pedido` | `saldo_pagado` | decimal(10,2) | RN-09: saldo = total − anticipo_pagado − saldo_pagado. |
| `pedido` | `fecha_envio` | timestamptz | RN-06: la validez de 15 días se cuenta desde el envío. |
| `pedido` | `fecha_vencimiento` | timestamptz | RN-06 / RN-08 / RF-14: fecha límite del anticipo; la usa la tarea diaria. |
| `zona_impresion` | `estado` | boolean | RF-02 pide **desactivar** zonas; el E-R no tenía dónde guardarlo. |
| `escala_descuento` | `estado` | boolean | RF-02 pide **desactivar** escalas. |
| `pago` | tabla nueva: `id_pago`, `id_pedido`, `tipo` (`ANTICIPO` \| `SALDO`), `monto`, `medio` (`TRANSFERENCIA` \| `EFECTIVO`), `fecha` | — | Historial de pagos. `anticipo_pagado` y `saldo_pagado` se recalculan desde esta tabla (suma por tipo) en la misma transacción en la que se registra el pago. |

| `auditoria` | tabla nueva: `id_auditoria`, `fecha`, `id_usuario`, `rol`, `accion`, `recurso`, `id_recurso`, `detalle` (jsonb) | — | Política de seguridad n.º 9 (taller de vulnerabilidades): acciones sensibles con fecha, hora y usuario responsable. |

Restricciones agregadas: `cantidad ≥ 1`, `monto > 0`, `tipo` y `medio` con valores válidos y
`cantidad_maxima ≥ cantidad_minima ≥ 1` en las escalas.

`id_pedido` e `id_detalle` son UUID para que MS3 los referencie sin FK física (los microservicios no comparten esquemas).
`id_estado` usa ids fijos 1–10 en el orden de los estados sembrados.

## MS3 · esquema `diseno`

| Tabla | Campo / tabla | Tipo | Motivo |
|---|---|---|---|
| `diseno_prenda` | `ancho_impresion_cm` | numeric(5,2) | RF-03 / RF-04: el tamaño de impresión (10–30 cm) determina los ppp. |
| `diseno_prenda` | `fondo_removido` | boolean | RF-04: indica si se aplicó «quitar fondo». |
| `diseno_prenda` | `id_pedido` | uuid | Listar los diseños de un pedido y validar contra MS1 que el pedido pertenece al usuario (el E-R solo tenía `id_detalle`). |
| `diseno_prenda` | `id_zona` | integer | Un detalle puede tener diseño en frente, espalda y manga; sin la zona no se sabe dónde va cada diseño en la vista previa. |
| `diseno_prenda` | `fecha_carga` | timestamptz | Orden e historial. |
| `cupo_ia_pedido` | tabla nueva: `id_pedido`, `usados`, `en_curso`, `bloqueado_en` | — | RF-08: contador atómico de generaciones (máximo 5) con un `UPDATE … WHERE usados < 5 AND en_curso = false` y bloqueo de una generación a la vez por pedido. |
| `cupo_ia_diario` | tabla nueva: `fecha` (PK), `usados` | — | RNF-08: máximo diario global de generaciones con IA (variable `IA_MAX_DIARIO`), con el mismo `UPDATE` condicional atómico. |

Notas:
- `resolucion_dpi` guarda los **ppp efectivos** al tamaño de impresión elegido (se recalcula al cambiar el tamaño).
- `url_archivo` y `url_resultado` guardan la **ruta interna** dentro del volumen de uploads; la API expone la URL autenticada
  `/api/diseno/disenos/{id}/archivo` (no hay carpeta pública).
- `coordenada_x` y `coordenada_y` son el **centro** del diseño expresado en % del área de impresión de la zona.
