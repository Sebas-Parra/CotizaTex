# Arquitectura de CotizaTex

## Vista general

```
                         Navegador (cliente · administrador · encargado)
                                         │  HTTP
                                         ▼
                    ┌───────────────── gateway (Nginx :8080) ─────────────────┐
                    │ límites por usuario (429) · cabeceras de seguridad      │
                    └──────┬──────────────┬──────────────┬──────────────┬─────┘
                           │ /            │ /api/auth    │ /api/cotiz.  │ /api/diseno
                           ▼              ▼              ▼              ▼
                  ┌──────────────┐ ┌────────────┐ ┌──────────────┐ ┌──────────────┐
                  │ frontend     │ │ MS2 auth   │ │ MS1 cotiz.   │ │ MS3 diseño   │
                  │ Next.js 14   │ │ Spring Boot│ │ NestJS 10    │ │ FastAPI      │
                  │ BFF (cookie  │ │ Java 21    │ │ Prisma       │ │ SQLAlchemy   │
                  │ httpOnly)    │ │ Flyway     │ │ PDFKit       │ │ Pillow       │
                  └──────┬───────┘ └─────┬──────┘ └──┬────────┬──┘ └──┬────────┬──┘
                         │ /bff → gateway │ JWKS ◀────┘        │       │        │
                         └────────────────┤ (RS256)            │       │        ▼
                                          │ ◀── contacto ──────┘       │  Proveedor IA
                                          │   (X-Internal-Key)         │  (Cloudflare FLUX
                                          │                            │   o mock local)
                                          │    MS1 ◀── pedido (JWT) ───┤
                                          │    MS1 ── diseños (JWT) ──▶│
                                          ▼                            ▼
                          ┌──────────────── PostgreSQL 16 ────────────────┐
                          │ esquema auth │ esquema cotizacion │ esq. diseno│
                          │ (ms_auth)    │ (ms_cotizacion)    │ (ms_diseno)│
                          └──────────────────────────────────────────────┘
                                         MS1/MS2 ──SMTP──▶ Mailpit (:8025)
```

Corresponde al diagrama de componentes del documento *Diagramas E-R, componentes, estados y objeto-estado*:

| Componente del diagrama | Dónde está |
|---|---|
| Aplicación web | `frontend/` (Next.js; sin reglas de negocio: el total lo calcula MS1) |
| API REST (punto único de entrada) | `gateway/nginx.conf` + validación en cada microservicio |
| Servicio de autenticación y cuentas | **MS2** `ms2-auth/` |
| Catálogo y tarifas · Cotización · Pedidos y pagos · Reportes · Tarea de vencimiento | **MS1** `ms1-cotizacion/` |
| Notificaciones | MS1 `infrastructure/correo` (cotización, vencida, pedido listo) y MS2 (verificación y activación) |
| Diseño y validación · Generación con IA | **MS3** `ms3-diseno-ia/` |
| Base de datos relacional | PostgreSQL con un esquema y un usuario por servicio |
| Almacenamiento de archivos | Volumen `ms3_uploads` (fuera de cualquier carpeta pública; descarga autenticada) |
| Proveedor de IA / Servicio de correo (externos) | Cloudflare Workers AI (o mock) / SMTP (Mailpit en local) |

## Microservicios

| | MS1 Cotización | MS2 Autenticación | MS3 Diseño e IA |
|---|---|---|---|
| Lenguaje | TypeScript · NestJS 10 | Java 21 · Spring Boot 3.3 | Python 3.12 · FastAPI |
| Persistencia | Prisma 5 → esquema `cotizacion` | JPA + Flyway → esquema `auth` | SQLAlchemy 2 + Alembic → esquema `diseno` |
| Requisitos | RF-01, 02, 05, 06, 07, 10, 11, 14 | RF-09, 12, 13 | RF-03, 04, 08 |
| Tablas | prenda, zona_impresion, escala_descuento, estado_pedido, pedido, detalle_pedido, detalle_zona, pago, auditoria | persona, usuario, rol, usuario_rol, token_verificacion | diseno_prenda, generacion_ia, cupo_ia_pedido, cupo_ia_diario |
| Pruebas | Jest (unitarias + integración con PostgreSQL) | JUnit 5 + MockMvc | pytest (+ concurrencia con PostgreSQL) |
| Documentación API | `/api/cotizacion/docs` | `/api/auth/swagger-ui.html` | `/api/diseno/docs` |

### MS1: arquitectura limpia

```
src/
├── domain/          reglas puras: calculadora (RN-01…05), agregado Pedido y máquina de estados (RN-06…10), dinero
├── application/     casos de uso + puertos (PedidoRepositorio, Notificador, GeneradorPdf, Reloj, Bitacora,
│                    VerificadorDisenos); no conocen Nest ni Prisma
├── infrastructure/  Prisma, PDFKit, nodemailer, clientes HTTP (MS2, MS3), JWT/JWKS, tarea programada
└── interfaces/      controladores REST, DTO (class-validator), guard de JWT y roles, filtro de errores,
                     interceptor de auditoría
```

Las dependencias apuntan hacia adentro: `interfaces` e `infrastructure` dependen de `application` y `domain`,
nunca al revés. Por eso las 116 pruebas unitarias corren sin base de datos ni red.

## Seguridad entre servicios

1. **Login:** el frontend llama a `POST /bff/sesion`; el BFF pide el token a MS2 y lo guarda en una cookie `httpOnly`
   y `SameSite=Lax`. El JavaScript del navegador nunca ve el JWT.
2. **Peticiones:** `/bff/{servicio}/…` → gateway → microservicio, con `Authorization: Bearer <JWT>`.
3. **Verificación:** MS1 y MS3 validan el JWT RS256 localmente con el JWKS público de MS2 (en caché). Cada servicio
   aplica sus roles (`CLIENTE`, `ADMIN`, `PRODUCCION`) y la propiedad del recurso.
4. **Servicio a servicio:**
   - MS1 → MS2: `GET /usuarios/{id}/contacto` con `X-Internal-Key` (correo del cliente para notificar).
   - MS3 → MS1: `GET /pedidos/{id}` con el JWT del usuario (MS1 decide el acceso).
   - MS1 → MS3: `GET /disenos?id_pedido=` con el JWT del usuario (regla «diseño obligatorio»).
5. **Límites:** gateway (por token o IP), MS2 (intentos de login por cuenta), MS3 (5 IA por pedido y tope diario).
6. **Bitácora:** MS1 registra las acciones sensibles en `cotizacion.auditoria`.

## Estados del pedido (RN-10)

```
Borrador ──solicitar (requiere diseño)──▶ Por revisar ──enviar (PDF + correo)──▶ Enviada
                                                                        │  aceptar      │ rechazar      │ 15 días
                                                                        ▼               ▼               ▼
                                                                    Aceptada        Rechazada        Vencida
                                                                        │ anticipo ≥ 50 %  (o 15 días → Vencida)
                                                                        ▼
                                          Entregado ◀─saldo 0─ Listo ◀── En producción ◀── Aprobado
```

## Despliegue local

`docker compose up -d --build` levanta: `postgres`, `mailpit`, `ms2-auth`, `ms1-cotizacion`, `ms3-diseno-ia`,
`frontend` y `gateway`. Perfiles opcionales: `test` (`postgres-test` en el puerto 5433) y `calidad` (`sonarqube`).
Cada servicio aplica sus migraciones y datos semilla al arrancar y expone un *healthcheck*.
