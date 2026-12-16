# CotizaTex

Sistema de cotización y gestión de pedidos para emprendimientos de camisetas por sublimación, con vista previa 2D y
generación del diseño con IA. **Estado: avance del 80 %** (ver [docs/INFORME_AVANCE.md](docs/INFORME_AVANCE.md)).

**ESPE · Construcción y Evolución del Software · Grupo 12** — Darwin Panchez (Product Owner) y Sebastián Parra
(Scrum Master).

| Rol | Qué puede hacer |
|---|---|
| Cliente | Registrarse y verificar su correo, armar el pedido con el total en vivo, subir o generar el diseño con IA (máx. 5), ubicarlo en la vista previa 2D, aceptar o rechazar la cotización y seguir el estado |
| Administrador (emprendedor) | Gestionar el catálogo y las tarifas, revisar y enviar la cotización en PDF por correo, registrar anticipos y saldos, ver reportes, bitácora y cuentas de encargado |
| Encargado de producción | Tablero de producción, descarga del diseño validado y cambio de estado (al marcar «Listo» se avisa al cliente) |

## Arranque rápido

Requisitos: Docker con Compose v2. Python 3 es opcional (solo para el script E2E).

```bash
cp .env.example .env                  # cambia las claves si lo vas a exponer
docker compose up -d --build --wait   # la primera vez tarda unos minutos
```

| Servicio | URL |
|---|---|
| Aplicación (a través del gateway) | http://localhost:8080 |
| Correos de prueba (Mailpit) | http://localhost:8025 |
| API MS1 · cotización | http://localhost:8080/api/cotizacion/docs |
| API MS2 · autenticación | http://localhost:8080/api/auth/swagger-ui.html |
| API MS3 · diseño e IA | http://localhost:8080/api/diseno/docs |

Usuarios semilla (contraseña `SEED_PASSWORD` del `.env`, por defecto `Cotizatex2026!`):

| Correo | Rol |
|---|---|
| `admin@cotizatex.local` | Administrador |
| `produccion@cotizatex.local` | Encargado de producción |
| `cliente@cotizatex.local` | Cliente |

**IA real:** define `CF_ACCOUNT_ID` y `CF_API_TOKEN` (Cloudflare Workers AI, modelo FLUX) en `.env`. Sin ellas se usa
un generador local de prueba, así que todo funciona sin internet.

## Verificar que todo funciona

```bash
python3 scripts/verificar_flujo.py    # 70 comprobaciones de punta a punta a través del gateway
bash scripts/evidencias.sh            # todas las pruebas + cobertura + lint → docs/evidencias/
```

En Windows: `powershell -File scripts/evidencias.ps1`. Si cambiaste los puertos en `.env`, pasa
`--base http://localhost:<GATEWAY_HOST_PORT> --mailpit http://localhost:<MAILPIT_UI_HOST_PORT>`.

## Estructura

```
gateway/          Nginx: rutas, límites de solicitudes y cabeceras de seguridad
frontend/         Next.js 14 + Tailwind (BFF con cookie httpOnly)
ms1-cotizacion/   NestJS + Prisma: cotización, pedidos, pagos, catálogo, reportes, PDF, bitácora
ms2-auth/         Spring Boot: registro, verificación, login JWT RS256 + JWKS, encargados
ms3-diseno-ia/    FastAPI: diseños, ppp, quitar fondo, IA con cupo atómico
infra/            Inicialización de PostgreSQL (un esquema y un usuario por servicio)
scripts/          Evidencias de calidad y verificación E2E
docs/             Documentación técnica y evidencias
.github/          Integración continua (develop → Pruebas → master)
```

## Documentación

| Documento | Contenido |
|---|---|
| [docs/INFORME_AVANCE.md](docs/INFORME_AVANCE.md) | Estado del avance (≈ 80 %) y pendientes del 20 % restante |
| [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) | Componentes, microservicios, seguridad entre servicios y estados |
| [docs/TRAZABILIDAD.md](docs/TRAZABILIDAD.md) | RF, RNF y vulnerabilidades → implementación → prueba |
| [docs/PLAN_PRUEBAS.md](docs/PLAN_PRUEBAS.md) | Estrategia, resultados y casos de prueba representativos |
| [docs/FLUJO_RAMAS.md](docs/FLUJO_RAMAS.md) | Ramas, pull requests y CI |
| [docs/DECISIONES.md](docs/DECISIONES.md) | Decisiones de diseño e implementación |
| [docs/CAMBIOS_MODELO.md](docs/CAMBIOS_MODELO.md) | Cambios respecto al diagrama E-R original |
| [docs/evidencias/](docs/evidencias/) | Reportes de pruebas, cobertura, ESLint y colección Postman |

## Ramas

`develop` (trabajo diario) → `Pruebas` (sistema completo con Docker Compose + E2E en el CI) → `master` (entrega).
Ver [docs/FLUJO_RAMAS.md](docs/FLUJO_RAMAS.md).
