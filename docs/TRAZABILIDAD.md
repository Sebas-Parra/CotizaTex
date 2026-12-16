# Matriz de trazabilidad

Relaciona cada requisito del documento *Definición de requisitos* (ISO/IEC/IEEE 29148) y cada vulnerabilidad del
*Taller de vulnerabilidades y riesgos* con el lugar donde se implementa y la prueba que lo demuestra.

## Requisitos funcionales

| ID | Requisito | HU | Implementación | Pruebas |
|---|---|---|---|---|
| RF-01 | Cálculo de la cotización en el servidor | HU-03 | MS1 `domain/calculadora-cotizacion.ts`, `POST /calcular`; frontend «Arma tu pedido» (total en vivo) | MS1 unitarias RN-01…RN-05 (caso obligatorio $218,50, precios alterados); integración `POST /calcular` |
| RF-02 | Gestión de prendas, recargos y descuentos | HU-02 | MS1 `GestionarCatalogo`, `/prendas`, `/zonas`, `/escalas`; pantalla «Catálogo y tarifas» | MS1 `gestionar-catalogo.spec.ts`, `catalogo-reporte.spec.ts`; integración «catálogo (RF-02)» |
| RF-03 | Vista previa 2D del diseño sobre la prenda | HU-06 | Frontend `components/Camiseta.tsx` y página de vista previa (SVG, arrastre, tamaño); MS3 `PATCH /disenos/{id}/configuracion` | MS3 `test_configuracion_recalcula_ppp…`; recorrido E2E |
| RF-04 | Rechazar < 150 ppp y quitar fondo | HU-05 | MS3 `imagenes.py`, `POST /disenos`, `POST /disenos/{id}/quitar-fondo` | MS3 `test_ppp.py`, `test_menos_de_150_ppp_se_rechaza_con_422`, `test_quitar_fondo_*` |
| RF-05 | Aceptación, anticipo, saldo y estados | HU-08, HU-09 | MS1 agregado `Pedido`, `RegistrarPago`, `CambiarEstadoProduccion`; tablero de producción | MS1 `pedido.spec.ts` (RN-07…RN-10); integración «FLUJO COMPLETO» |
| RF-06 | Documento de cotización por correo | HU-04 | MS1 `PdfKitGenerador`, `EnviarCotizacion`, `CorreoNotificador` | MS1 `EnviarCotizacion genera el PDF y notifica…`; E2E (correo en Mailpit con PDF) |
| RF-07 | Reportes de ventas por periodo | HU-11 | MS1 `GenerarReporteVentas`, `GET /reportes/ventas`; pantalla «Reportes» | MS1 «Reporte de ventas (RF-07)»; integración |
| RF-08 | Diseño con IA, máx. 5 por pedido | HU-07 | MS3 `routers/ia.py`, `servicios/cupo_ia.py` (UPDATE atómico), proveedor Cloudflare/mock | MS3 `test_limite_de_5…`, `test_40_hilos_simultaneos…` (PostgreSQL) |
| RF-09 | Login de cuentas verificadas con acceso por rol | HU-01 | MS2 `AuthService.login`, JWT RS256 + JWKS; guards de MS1/MS3; middleware del frontend | MS2 `AuthFlujoTest`; MS1 integración «seguridad» (401/403) |
| RF-10 | Notificar por correo cambios relevantes | HU-08 | MS1 `Notificador`: cotización enviada, vencida, pedido listo | MS1 casos de uso (mocks del notificador); E2E |
| RF-11 | Estado de los pedidos para el cliente | HU-10 | MS1 `GET /pedidos/mios`; pantalla «Mis pedidos» | MS1 `ConsultarPedidos…`; integración |
| RF-12 | Registro y verificación del correo | HU-12 | MS2 `/registro`, `/verificar`, `/reenviar-verificacion` | MS2 «Registro → login bloqueado sin verificar → …» |
| RF-13 | Crear y desactivar cuentas de encargado | HU-13 | MS2 `EncargadoService`; pantalla «Encargados» | MS2 «Administrador crea encargado → activa → …» |
| RF-14 | Vencimiento a los 15 días sin anticipo | HU-08 | MS1 `VencerCotizaciones` + cron 00:05 + `POST /tareas/vencer-cotizaciones` | MS1 «RF-14 vencimiento automático»; integración «VENCIMIENTO» |

## Requisitos no funcionales

| ID | Requisito | Cómo se cumple | Evidencia |
|---|---|---|---|
| RNF-01 | Usabilidad (SUS ≥ 70) | Flujo guiado en 3 pasos, total en vivo, mensajes en español | Prueba SUS con 5 usuarios (pendiente, Sprint 5) |
| RNF-02 | Cálculo ≤ 2 s; IA ≤ 30 s | Cálculo en memoria con `decimal.js`; timeout de 30 s al proveedor de IA | MS3 `test_proveedor_que_tarda_mas_del_limite_da_503` |
| RNF-03 | Hash, HTTPS, rol en servidor, precios en servidor | BCrypt (MS2); guards por rol en cada servicio; `ValidationPipe whitelist` descarta precios | MS1 «PRECIOS ALTERADOS», «rol incorrecto → 403» |
| RNF-04 | Solo PNG/JPG ≤ 10 MB por contenido real, fuera de la carpeta pública | *Magic bytes* + decodificación con Pillow; volumen privado y descarga autenticada | MS3 `test_rechaza_por_magic_bytes_o_contenido`, `test_archivo_que_no_es_imagen_aunque_diga_png` |
| RNF-05 | Datos mínimos (LOPDP), sin datos personales en logs | Solo nombres, cédula, correo y teléfono opcional; los logs no incluyen correos | Revisión de formularios y logs |
| RNF-06 | Responsive desde 360 px | Tailwind *mobile-first*; tablas con desplazamiento interno | Recorrido en Chrome headless a 375 px sin desplazamiento horizontal |
| RNF-07 | Cobertura ≥ 70 % y revisión entre pares | Umbral de Jest (70 %) que falla el CI; PR obligatorio hacia `Pruebas` y `master` | `docs/evidencias/ms1/coverage` (99,5 %); `docs/FLUJO_RAMAS.md` |
| RNF-08 | 5 generaciones por pedido y máximo diario global | `cupo_ia_pedido` + `cupo_ia_diario` (`IA_MAX_DIARIO`) | MS3 `test_cupo_diario_*`, `test_limite_de_5…` |
| RNF-09 | Si la IA falla: aviso en ≤ 35 s y «Subir diseño» | Timeout de 30 s → 503 con mensaje; no se descuenta el intento | MS3 `test_fallo_del_proveedor_marca_fallida…` |

## Vulnerabilidades y política de seguridad (Taller de vulnerabilidades)

| Vulnerabilidad / política | Control implementado | Prueba |
|---|---|---|
| V-01 Carga de archivos sin validación · Política 1 | PNG/JPG ≤ 10 MB verificados por contenido, reprocesados con Pillow, guardados fuera de la carpeta pública | MS3 `test_ppp.py` (magic bytes, tamaño) y `test_disenos_api.py` |
| V-02 Precio calculado en el navegador · Política 2 | Total siempre en MS1 desde el catálogo vigente; campos de precio del cliente descartados | MS1 «PRECIOS ALTERADOS» (unitaria e integración) |
| V-03 Textos sin sanitizar · Política 3 | Validación con DTO y longitudes máximas en los tres servicios; React escapa la salida; PDF como texto plano | Validaciones 400 en las suites de integración |
| V-04 Ausencia de límites de uso · Política 8 | Gateway: `limit_req` por usuario o IP (429). MS2: 5 logins fallidos por cuenta cada 15 min y 3 reenvíos cada 15 min. MS3: 5 IA por pedido + tope diario | MS2 `LimitadorIntentosTest` y «V-04 · …»; prueba manual con `curl` en el gateway |
| V-05 Enlaces de cotización predecibles · Política 5 | Sin enlaces públicos: pedido y PDF solo con sesión y siendo dueño; ids UUID v4; tokens de verificación de 256 bits, de un solo uso y válidos por 24 h | MS1 «un cliente no ve ni acepta pedidos ajenos → 403»; MS2 token de un solo uso (`isGone`) |
| Política 4 Datos personales (LOPDP) | Datos mínimos; MS1 obtiene el correo de MS2 solo para enviar el mensaje | — |
| Política 6 Comunicación segura | Clave interna `X-Internal-Key` entre MS1 y MS2; JWT firmado RS256 entre servicios; HTTPS en el despliegue | MS2 «Contacto interno requiere clave interna o rol ADMIN» |
| Política 7 Credenciales | Todo secreto en `.env` (ignorado por git); `.env.example` sin secretos reales | `.gitignore` |
| Política 9 Registro de eventos | Bitácora `auditoria` con fecha, usuario, rol y acción; pantalla «Bitácora» | MS1 `auditoria.spec.ts` (AUD-01…06) e integración «bitácora» |
