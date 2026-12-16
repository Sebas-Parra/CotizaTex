# Plan y reporte de pruebas

## Resumen de ejecución (16/12/2026)

| Servicio | Tipo | Herramienta | Resultado | Evidencia |
|---|---|---|---|---|
| MS1 cotización | Unitarias (domain + application) | Jest + ts-jest | **116/116** · cobertura 99,5 % sentencias, 99,1 % ramas (umbral 70 %) | `docs/evidencias/ms1/unitarias.txt`, `coverage/index.html` |
| MS1 cotización | Integración HTTP + PostgreSQL real | Jest + Supertest | **18/18** | `docs/evidencias/ms1/integracion.txt` |
| MS1 cotización | Análisis estático | ESLint (+ plugin security), Prettier, `tsc` | 0 errores, 0 avisos | `eslint.txt`, `eslint-report.html`, `tsc.txt` |
| MS2 autenticación | Unitarias + integración (H2, MockMvc) | JUnit 5 + AssertJ | **27/27** | `docs/evidencias/ms2-ms3/ms2-junit.txt` |
| MS3 diseño e IA | Unitarias + API + concurrencia en PostgreSQL | pytest | **45/45** | `docs/evidencias/ms2-ms3/ms3-pytest.txt` |
| Sistema | End-to-end a través del gateway | `scripts/verificar_flujo.py` | **70/70** comprobaciones | Salida en consola / job `e2e-compose` del CI |
| Sistema | Manual (API) | Postman | Colección con el flujo completo | `docs/evidencias/CotizaTex.postman_collection.json` |

Todo se regenera con `bash scripts/evidencias.sh` (Linux/macOS) o `scripts/evidencias.ps1` (Windows) y se ejecuta
automáticamente en cada push y PR (ver `docs/FLUJO_RAMAS.md`).

## Estrategia

- **Pirámide:** muchas pruebas unitarias del dominio (reglas RN-01 a RN-14 sin base de datos ni framework), menos
  pruebas de integración con la base real y un recorrido E2E que cruza los cuatro servicios.
- **Dobles de prueba:** los casos de uso de MS1 reciben repositorios, notificador, generador de PDF y reloj por
  constructor (puertos). En las pruebas se reemplazan por repositorios en memoria y `jest.fn()`; en MS3, MS1 y el
  proveedor de IA se reemplazan por dobles (`MS1Falso`, `ProveedorControlable`).
- **Datos frontera:** 19/20 prendas para el descuento, anticipo exacto del 50 %, día 15 y 16 de vigencia, 149/150 ppp,
  10 MB exactos y 10 MB + 1 byte.
- **Seguridad como prueba:** precios alterados, roles cruzados, pedidos ajenos, tokens con otra clave o expirados,
  archivos disfrazados, límites de uso (429) y bitácora.

## Casos de prueba representativos

Formato del taller de pruebas unitarias: método bajo prueba, escenario, doble (mock) y aserción principal.

### MS1 · Cotización (Jest)

| ID | Método | Escenario | Mock | Aserción |
|---|---|---|---|---|
| C01 | `calcularCotizacion()` | 25 camisetas cuello redondo, frente + espalda (caso obligatorio) | Catálogo semilla en memoria | `expect(total.toFixed(2)).toBe('218.50')` |
| C02 | `calcularCotizacion()` | El cliente envía `precioUnitario: 0.01` y `total: 1` | Catálogo semilla en memoria | Total recalculado = `218.50`; se ignoran los precios enviados |
| C03 | `calcularCotizacion()` | 19 prendas vs 20 prendas (frontera del descuento) | Escala 20–49 → 5 % | `descuento` = 0 con 19 y > 0 con 20 |
| C04 | `CrearPedido.ejecutar()` | Pedido válido de un cliente | `PedidoRepositorio` en memoria, `Reloj` fijo | `estado` = «Borrador», `idCliente` = usuario del token, total `218.50` |
| C05 | `CrearPedido.ejecutar()` | Cantidad inválida (0) | `PedidoRepositorio` en memoria | `rejects.toThrow(ValidacionError)` y no se guarda nada |
| C06 | `EnviarCotizacion.ejecutar()` | Pedido «Por revisar» | `GeneradorPdf` y `Notificador` con `jest.fn()` | `pdf.cotizacion` llamado una vez; `cotizacionEnviada` con un `Buffer`; vence a +15 días |
| C07 | `EnviarCotizacion.ejecutar()` | Pedido en «Borrador» | `Notificador` con `jest.fn()` | `rejects.toThrow(ConflictoEstadoError)`; `cotizacionEnviada` no llamado |
| C08 | `Pedido.registrarPago()` | Anticipo exacto del 50 % ($109,25) | — (dominio puro) | `estado` = «Aprobado» |
| C09 | `Pedido.registrarPago()` | Anticipo menor al 50 % | — | Se registra el pago y `estado` sigue «Aceptada» |
| C10 | `Pedido.cambiarEstado()` | Entregar con saldo pendiente | — | Lanza error de regla de negocio (422) |
| C11 | `VencerCotizaciones.ejecutar()` | Una enviada hace 16 días y otra hace 10 | `Reloj` controlable, `Notificador` mock | Solo la primera queda «Vencida» y se notifica |
| C12 | `SolicitarRevision.ejecutar()` | Pedido inexistente | `repo.obtenerPorId` → `null` | `rejects.toThrow(NoEncontradoError)`; `repo.guardar` no llamado |
| C13 | `AuditoriaInterceptor.intercept()` | Pago registrado con éxito | `Bitacora.registrar` con `jest.fn()` | Llamado con usuario, rol `ADMIN`, `idRecurso` y cuerpo enviado |
| C14 | `AuditoriaInterceptor.intercept()` | La acción falla (409) | `Bitacora.registrar` con `jest.fn()` | Propaga el error y no registra |
| C15 | `POST /pedidos/:id/aceptar` (integración) | Un cliente acepta un pedido ajeno | PostgreSQL real + JWT de prueba | `403` |
| C16 | `GET /auditoria` (integración) | Enviar → aceptar → pagar → rechazar (inválido) | PostgreSQL real | Lista `[PAGO_REGISTRADO, COTIZACION_ACEPTADA, COTIZACION_ENVIADA]`; el 409 no aparece |
| C17 | `SolicitarRevision.ejecutar()` | Pedido en Borrador sin diseños en MS3 | `VerificadorDisenos.tieneDisenos` → `false` | `rejects.toThrow(ReglaNegocioError)`; se llamó con el JWT del cliente; sigue «Borrador» |
| C18 | `SolicitarRevision.ejecutar()` | MS3 no responde | `tieneDisenos` → rechaza con `ServicioNoDisponibleError` | Error 503 y el pedido sigue «Borrador» |
| C19 | `CorreoNotificador.enviar()` | El SMTP falla 3 veces | `sendMail` con `jest.fn()` que rechaza; `Bitacora` mock | 3 intentos; registra `CORREO_FALLIDO` sin el correo del cliente; no lanza error |

### MS2 · Autenticación (JUnit 5)

| ID | Método | Escenario | Mock | Aserción |
|---|---|---|---|---|
| A01 | `POST /registro` → `POST /login` | Cuenta nueva sin verificar | `JavaMailSender` con `@MockBean` | Registro `201`; login `403` «verificar» |
| A02 | `GET /verificar` | Token usado dos veces | `JavaMailSender` mock | Primera vez `200`, segunda `410 Gone` |
| A03 | `POST /registro` | Cédula inválida, correo duplicado o contraseña débil | — | `400` / `409` con el campo en `detalles` |
| A04 | `CedulaEcuatoriana.esValida()` | Cédulas válidas e inválidas (dígito verificador) | — | `true` / `false` |
| A05 | `LimitadorIntentos.verificar()` | 3 eventos con máximo 3 | Reloj manual | Lanza `ApiException` con estado `429` y «15 min» |
| A06 | `LimitadorIntentos.verificar()` | Pasan 15 minutos | Reloj manual adelantado | No lanza excepción |
| A07 | `POST /login` | 5 contraseñas incorrectas y luego la correcta | — | Cinco `401` y luego `429` |
| A08 | `POST /reenviar-verificacion` | Cuarto reenvío en 15 minutos | — | `429` |
| A09 | Encargado: crear → activar → desactivar | Flujo del administrador | `JavaMailSender` mock | Login `200`, luego `403` al desactivar, `200` al reactivar |

### MS3 · Diseño e IA (pytest)

| ID | Método | Escenario | Mock | Aserción |
|---|---|---|---|---|
| D01 | `POST /disenos` | Imagen de 149 ppp al tamaño elegido | `MS1Falso` | `422` |
| D02 | `POST /disenos` | Archivo de texto renombrado a `.png` | `MS1Falso` | `415` (se verifica el contenido real, no la extensión) |
| D03 | `validar_imagen()` | Archivo vacío y de 10 MB + 1 byte | — | `ErrorImagen` |
| D04 | `POST /disenos/{id}/quitar-fondo` | Fondo uniforme / no uniforme | `MS1Falso` | PNG con transparencia / `422` |
| D05 | `POST /ia/generaciones` | Sexta generación del mismo pedido | `ProveedorControlable` (mock) | `429` y `restantes` = 0 |
| D06 | `POST /ia/generaciones` | El proveedor responde error | `ProveedorControlable.modo = "error"` | `503` «Subir diseño»; `usados` = 0 |
| D07 | `POST /ia/generaciones` | El proveedor tarda más de 30 s | `ProveedorControlable.modo = "lento"` | `503`; no se descuenta el intento |
| D08 | `cupo_ia.reservar()` | 40 hilos simultáneos en PostgreSQL | — (BD real) | Solo una reserva exitosa; `usados` = 1 |
| D09 | `cupo_ia.reservar_diario()` | Límite diario 2, tercera reserva | — | `CupoDiarioAgotado`; otro día tiene su propio cupo |
| D10 | `POST /ia/generaciones` | Cupo diario agotado (`ia_max_diario = 0`) | `dependency_overrides` de la configuración | `429` «límite diario»; `usados` del pedido = 0 |

## Pendientes

- **Usabilidad (RNF-01):** cuestionario SUS con 5 estudiantes que coticen 25 camisetas (Sprint 5).
- **Rendimiento (RNF-02):** medición del p95 de `POST /calcular` con 10 usuarios simultáneos.
- **SonarQube:** `docker compose --profile calidad up -d sonarqube` y `npm run sonar` en MS1 para la captura del
  *quality gate*.
