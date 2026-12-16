# Informe de avance · CotizaTex (≈ 80 %)

**Fecha:** 16/12/2026 · **Grupo 12** · Darwin Panchez (PO) y Sebastián Parra (SM)

Este corte es un **avance del 80 %**. El núcleo funcional (RF-01 a RF-14) y los controles de seguridad del taller
están construidos y probados. Falta la validación con usuarios, las mediciones de rendimiento, el despliegue con
HTTPS y la documentación para el usuario final, previstos para los Sprints 4 y 5 (enero de 2027).

## Estado por sprint

| Sprint | Historias | Estado |
|---|---|---|
| 0 · Fundación | Arquitectura, BD, prototipo, pruebas de la API de IA | ✅ Terminado |
| 1 · Catálogo | HU-01 login por roles, HU-02 tarifas, HU-05 subida de diseño, HU-12, HU-13 | ✅ Terminado |
| 2 · Cotización | HU-03 motor de cálculo, HU-04 envío del PDF | ✅ Terminado |
| 3 · Mockup y pedido | HU-06 vista previa 2D, HU-08 registro de anticipo | ✅ Terminado |
| 4 · Motor de IA | HU-07 generación con IA y selección | 🟡 Funciona con el proveedor simulado; falta probarlo con Cloudflare real y ajustar los prompts (R01) |
| 5 · Producción | HU-09 tablero, HU-11 reportes, prueba SUS | 🟡 Tablero y reportes listos; **falta la prueba SUS** y los ajustes que salgan de ella |

## Lo que está hecho (80 %)

- **4 servicios + gateway en Docker Compose:** MS1 cotización (NestJS), MS2 autenticación (Spring Boot), MS3 diseño
  e IA (FastAPI), frontend (Next.js) y Nginx.
- **RF-01 a RF-14** implementados (ver `TRAZABILIDAD.md`).
- **Seguridad del taller:**
  - V-01: carga de archivos verificada por contenido.
  - V-02: precios calculados en el servidor.
  - V-03: validación de entradas.
  - V-04: límites de uso en el gateway y en MS2.
  - V-05: sin enlaces públicos.
  - Política n.º 9: bitácora de acciones sensibles.
- **Calidad:**
  - 116 unitarias y 18 de integración en MS1 (cobertura del 99,5 %).
  - 27 pruebas en MS2 y 45 en MS3.
  - E2E con 70 comprobaciones.
  - ESLint sin errores.
- **CI por ramas** `develop → Pruebas → master` con GitHub Actions.

## Lo que falta (20 %)

| Pendiente | Requisito | Responsable | Sprint |
|---|---|---|---|
| Prueba de usabilidad SUS con 5 estudiantes (meta ≥ 70) y ajustes de interfaz | RNF-01, OE7 | Darwin | 5 |
| Medición de rendimiento: p95 de `/calcular` ≤ 2 s con 10 usuarios | RNF-02 | Sebastián | 5 |
| Probar la IA real (Cloudflare FLUX): calidad de imágenes, tiempos y prompts guiados | RF-08, R01 | Sebastián | 4 |
| Varias opciones de IA por generación para que el cliente elija (hoy es 1 imagen por intento) | HU-07 | Sebastián | 4 |
| Despliegue en un servidor con HTTPS (certificado) | RNF-03, política 6 | Sebastián | 5 |
| Análisis en SonarQube con captura del *quality gate* | RNF-07 | Darwin | 5 |
| Indicadores del mes en el panel del emprendedor (aceptación, ventas, producción) | Pantalla 4 del prototipo | Darwin | 5 |
| Manual de usuario y video de demostración | Artefactos del proyecto | Ambos | 5 |
| Revisión con el emprendedor y retrospectiva final | Scrum | Ambos | 5 |

## Riesgos al corte

| Riesgo | Estado |
|---|---|
| R01 Diseños IA imprecisos | Abierto: falta probar con el proveedor real. Mitigado con «Subir diseño» siempre disponible |
| R02 Cuotas y costos de IA | Controlado: 5 por pedido + tope diario (`IA_MAX_DIARIO`) |
| R03 Sobrecarga académica | Se usa el receso de fin de año como holgura |
| R07 Fallos de seguridad | Controlado: controles del taller implementados y probados; falta HTTPS en el despliegue |
