# Decisiones de diseño e implementación

Cuando la consigna era ambigua se eligió la opción más simple que cumple los requisitos. Cada decisión indica el motivo.

## Arquitectura e infraestructura

1. **Prefijo de rutas por servicio.** Cada microservicio publica sus rutas bajo su prefijo (`/api/auth`, `/api/cotizacion`,
   `/api/diseno`) también dentro del contenedor, por lo que el gateway reenvía la ruta sin reescribirla. En consecuencia, el
   `GET /health` de cada servicio es `GET /api/<servicio>/health` (el del gateway es `GET /health`).
2. **Un esquema y un usuario de BD por servicio.** `infra/postgres/init.sh` crea `auth`, `cotizacion` y `diseno`, con los
   usuarios `ms_auth`, `ms_cotizacion` y `ms_diseno`, dueños de su esquema y con `search_path` fijo. Un servicio no puede leer
   ni escribir en otro esquema (verificado: `permission denied for schema`).
3. **Migraciones:** Flyway (MS2), Prisma Migrate (MS1) y Alembic (MS3), ejecutadas al arrancar cada contenedor. Los datos
   semilla son idempotentes.
4. **Claves RSA de MS2.** Se generan la primera vez (RSA 2048) y se guardan en el volumen `ms2_keys` para que los tokens
   sigan siendo válidos tras reiniciar. El `kid` es el *thumbprint* de la clave. MS1 (jose) y MS3 (PyJWT) leen el JWKS y lo
   guardan en caché: no llaman a MS2 en cada petición.
5. **Comunicación MS1 → MS2.** Para enviar correos al cliente, MS1 necesita su dirección; la obtiene por HTTP desde
   `GET /api/auth/usuarios/{id}/contacto` con la cabecera `X-Internal-Key` (clave compartida en `.env`). MS1 nunca lee el
   esquema `auth`.
6. **Comunicación MS3 → MS1.** MS3 reenvía el JWT del usuario a `GET /api/cotizacion/pedidos/{id}`; así MS1 aplica sus
   propias reglas de acceso (dueño, ADMIN o PRODUCCION) y MS3 además comprueba que `idCliente` sea el usuario del token
   para las operaciones que modifican el diseño.
7. **Frontend con BFF.** El navegador nunca ve el JWT: `POST /bff/sesion` inicia sesión en MS2 y guarda el token en una
   cookie `httpOnly; SameSite=Lax`. Las llamadas a `/bff/{servicio}/...` se reenvían al gateway con `Authorization: Bearer`.
   El middleware de Next decodifica (sin verificar) el JWT solo para proteger rutas y armar el menú; la verificación real la
   hacen los microservicios.
8. **Puertos configurables.** Todos los puertos del host se pueden cambiar en `.env` (p. ej. si 8025 ya está ocupado).

## MS1 (cotización)

9. **Arquitectura limpia.** `domain` no importa Nest ni Prisma; `application` depende solo de puertos (interfaces)
   y la infraestructura los implementa. Los casos de uso son clases de TypeScript puro registradas en Nest con *factories*.
10. **Dinero con `decimal.js`** (precisión 40, redondeo HALF_UP a 2 decimales). La API expone los importes como números con
    2 decimales; los montos de entrada (`monto`, `precioBase`, `recargoPrecio`) se aceptan como texto o número y se validan
    con `IsDecimal` (máx. 2 decimales).
11. **Anticipos parciales.** RN-08 dice que el pedido se aprueba con anticipo ≥ 50 %. Se permite registrar anticipos
    parciales (se acumulan); el pedido pasa a «Aprobado» cuando el acumulado alcanza el 50 % antes de `fecha_vencimiento`.
    Un anticipo menor al 50 % se registra, pero el pedido sigue «Aceptada».
12. **Códigos HTTP.** 400 datos inválidos (incluye cantidad no entera o < 1), 403 rol o dueño incorrecto, 404 inexistente,
    **409 transición inválida** (RN-10) o acción incompatible con el estado, **422** regla de negocio con datos bien
    formados (anticipo vencido, entrega con saldo, escala solapada).
13. **Quién hace cada transición.** Cliente: Borrador → Por revisar, aceptar y rechazar. Administrador: enviar, registrar
    pagos (el anticipo suficiente aprueba). Producción (o administrador): En producción → Listo → Entregado.
14. **Vencimiento (RF-14).** Cron diario a las 00:05 (America/Guayaquil) que vence las cotizaciones «Enviada» o «Aceptada»
    cuya `fecha_vencimiento` ya pasó. También existe `POST /tareas/vencer-cotizaciones` (ADMIN) para demostrarlo sin esperar.
15. **Escalas de descuento.** Dos escalas activas no pueden solaparse (422). Si ninguna escala cubre la cantidad, el
    descuento es 0 %.
16. **Correos sin bloquear el flujo.** Cada correo se intenta hasta 3 veces (espera de 1 s y luego 2 s; variables
    `CORREO_INTENTOS` y `CORREO_ESPERA_MS`). Si todos fallan, el cambio de estado se guarda igual y se registra
    `CORREO_FALLIDO` en la bitácora, sin el correo del cliente, para que el administrador lo vea; el cliente puede
    descargar el PDF desde la web. Así se cumple «reintenta 3 veces y registra los fallos» del diagrama de componentes.
17. **Reporte de ventas (RF-07).** Cuenta como venta todo pedido Aprobado, En producción, Listo o Entregado, filtrado por
    `fecha_creacion` en hora de Ecuador; incluye totales vendidos, cobrados, por cobrar, por prenda y por día.
18. **Pruebas de integración con `postgres-test`** del compose (perfil `test`, puerto 5433, en tmpfs) en lugar de
    Testcontainers: no depende de que Testcontainers detecte Docker y es igual en Linux y Windows.
19. **Concurrencia de pagos.** Los pagos se guardan en una transacción que recalcula los acumulados desde la tabla `pago`.
    No se usa bloqueo pesimista porque un único administrador registra los pagos.

## MS3 (diseño e IA)

20. **Un diseño por detalle y zona.** Subir otro diseño para la misma zona reemplaza al anterior.
21. **El diseño es común a todas las tallas.** El frontend arma un pedido de una prenda y un color con varias tallas
    (un detalle por talla); el diseño se asocia al **primer detalle** del pedido y producción lo aplica a todas las tallas.
    La API admite cualquier detalle, así que un frontend futuro puede tener diseños distintos por detalle.
22. **Quitar fondo:** `rembg` se usa si está instalado, pero **no** se incluye en la imagen Docker (pesa más de 1 GB con
    onnxruntime y descarga modelos de internet). Por defecto se usa Pillow: si las 4 esquinas tienen un color uniforme
    (tolerancia 32), se rellena con transparencia desde cada esquina (*flood fill*); si no, se responde 422 pidiendo un PNG
    con transparencia. El resultado siempre es PNG.
23. **Límite de IA atómico.** `cupo_ia_pedido` se actualiza con un único `UPDATE … SET usados = usados + 1, en_curso = true
    WHERE usados < 5 AND (en_curso = false OR bloqueado_en < now() − 2 min) RETURNING usados`. Si no hay fila afectada, se
    responde 429 (cupo agotado) o 409 (generación en curso). Si el proveedor falla o supera 30 s: FALLIDA, se devuelve el
    intento (`usados − 1`) y se responde **503** sugiriendo «Subir diseño». El bloqueo de 2 minutos evita que un proceso
    caído deje el pedido bloqueado para siempre.
24. **Proveedor de IA.** Cloudflare Workers AI con `@cf/black-forest-labs/flux-1-schnell` (`steps: 4`) cuando existen
    `CF_ACCOUNT_ID` y `CF_API_TOKEN`; si no, `ProveedorIAMock` dibuja con Pillow un PNG 1024×1024 determinista con el texto,
    para que todo funcione sin internet.
25. **ppp efectivos.** `ppp = ancho_px ÷ (ancho_cm ÷ 2,54)`. La vista previa limita el tamaño máximo a
    `ancho_px ÷ 150 × 2,54` cm, y el área de la manga a ~11 cm. Una imagen IA de 1024 px admite hasta 17,3 cm.
26. **Edición del diseño** solo mientras el pedido está «Borrador» o «Por revisar» (409 en otro estado).

## Frontend

27. **Fuente del sistema** (sin Google Fonts) para que la imagen se compile aunque no haya internet estable.
28. **Vista previa en SVG**: la camiseta mide ~50 cm (5,6 unidades/cm); las áreas punteadas son Frente y Espalda de
    30×40 cm y Manga de ~11×11 cm. El arrastre usa *pointer events* (mouse y táctil) y se limita al área.
29. **Total en vivo**: cada cambio del formulario llama a `POST /api/cotizacion/calcular` (con 350 ms de espera); el
    navegador nunca calcula precios.

## Seguridad (Taller de vulnerabilidades y riesgos)

30. **Límites de uso en dos capas (V-04, política n.º 8).** El gateway Nginx limita por usuario: la clave es el token
    `Authorization`, porque todas las peticiones del frontend llegan desde el contenedor del BFF y la IP no distingue
    usuarios. Sin sesión limita por IP. Valores: 20 r/s general (ráfaga 40), 6 generaciones de IA/min, 20 subidas/min
    y 60 peticiones anónimas/min (login, registro, reenvío y activación). Excedido el límite responde **429** en JSON.
    Como la IP del BFF es compartida, la protección contra fuerza bruta se hace **por cuenta en MS2**:
    5 intentos fallidos por correo o usuario cada 15 min (el sexto, aunque sea correcto, recibe 429) y 3 reenvíos del
    correo de verificación cada 15 min. Los contadores de MS2 viven en memoria (una sola instancia) y se reinician
    al reiniciar el servicio.
31. **Bitácora de acciones sensibles (política n.º 9).** Tabla `cotizacion.auditoria` con un decorador `@Auditar` y un
    interceptor global en MS1. Solo se registran las acciones que terminan bien; un fallo al escribir la bitácora se
    registra en el log y no deshace la acción del usuario. Cubre: catálogo y precios, envío, aceptación y rechazo de
    cotizaciones, pagos, cambios de estado y vencimientos (manual y tarea diaria, esta con rol `SISTEMA`).
    `GET /api/cotizacion/auditoria` (solo ADMIN) y la pantalla «Bitácora» la muestran. En `detalle` se guarda el
    cuerpo de la petición (máx. 2000 caracteres), que en MS1 nunca lleva contraseñas.
32. **Tope diario global de IA (RNF-08).** Además de las 5 generaciones por pedido, `diseno.cupo_ia_diario` limita las
    generaciones de todo el sistema por día (hora de Ecuador) con el mismo `UPDATE … WHERE usados < límite`.
    `IA_MAX_DIARIO` (100 por defecto). Si se agota, responde 429 y no descuenta el intento del pedido. Si el
    proveedor falla, también se devuelve el cupo del día.
33. **Cabeceras de seguridad** en el gateway: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
    `Referrer-Policy` y `server_tokens off`. HTTPS queda a cargo del despliegue (proxy o certificado); en local se usa HTTP.
34. **Sanitización (V-03).** React escapa todo el texto que muestra (no se usa `dangerouslySetInnerHTML`) y el PDF se
    dibuja con PDFKit como texto plano, por lo que no se interpreta HTML. Las entradas se validan con
    `class-validator` (MS1), Bean Validation (MS2) y Pydantic (MS3), con longitudes máximas.
35. **Enlaces de cotización (V-05).** No hay enlaces públicos de cotización. El cliente ve su pedido y descarga el PDF
    solo con sesión y siendo el dueño (403 para pedidos ajenos). Los ids son UUID v4 y los enlaces de verificación y
    activación usan tokens aleatorios de 256 bits, de un solo uso y válidos por 24 h.

## Flujo de trabajo

36. **Ramas `develop` → `Pruebas` → `master`.** Se trabaja en `develop`; los cambios pasan a `Pruebas` por PR, donde el
    CI además levanta el stack completo con Docker Compose y ejecuta el flujo E2E; `master` solo recibe PR desde
    `Pruebas`. Detalle en `docs/FLUJO_RAMAS.md`.
37. **Diseño obligatorio para solicitar la cotización.** El diagrama de estados exige un Diseño_Prenda validado para
    pasar de «Borrador» a «Por revisar». MS1 lo consulta a MS3 (`GET /api/diseno/disenos?id_pedido=…`) reenviando el
    JWT del cliente; todo diseño guardado en MS3 ya cumple ≥ 150 ppp. Sin diseños responde **422**; si MS3 no
    responde, **503** y el pedido sigue en «Borrador». Primero se valida la transición, para no llamar a MS3 en vano.
