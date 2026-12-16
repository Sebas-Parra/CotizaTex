# Flujo de ramas e integración continua

```
 feature/… ──PR──▶ develop ──PR──▶ Pruebas ──PR──▶ master
                     │               │               │
                     ▼               ▼               ▼
                  CI: pruebas     CI: pruebas     CI: pruebas
                  por servicio    + Compose       + Compose
                                  + flujo E2E     + flujo E2E
```

| Rama | Para qué sirve | Qué corre el CI (`.github/workflows/ci.yml`) |
|---|---|---|
| `develop` | Integración diaria del trabajo | MS1: lint, formato, tipos, unitarias (umbral 70 %), integración con PostgreSQL y build · MS2: JUnit · MS3: pytest con PostgreSQL · Frontend: tipos, lint y build |
| `Pruebas` | Candidata a entrega: se valida el sistema completo | Lo anterior + `docker compose up --build --wait` y `scripts/verificar_flujo.py` (70 comprobaciones a través del gateway) |
| `master` | Versión entregada / demostrable | Igual que `Pruebas`; solo recibe PR desde `Pruebas` |

## Lo que hay que hacer en GitHub (una sola vez)

1. Crear el repositorio vacío y subir las tres ramas:
   ```bash
   git remote add origin https://github.com/Sebas-Parra/CotizaTex.git
   git push -u origin master develop Pruebas
   ```
2. **Settings → General → Default branch:** `develop` (los PR se abren contra esa rama por defecto).
3. **Settings → Branches → Add branch protection rule** para `master` y para `Pruebas`:
   - *Require a pull request before merging* y *Require approvals: 1* (RNF-07: revisión entre pares).
   - *Require status checks to pass before merging*: marcar los cinco checks del workflow **CI**
     (`MS1 · NestJS…`, `MS2 · Spring Boot…`, `MS3 · FastAPI…`, `Frontend · Next.js…` y
     `Stack completo · Docker Compose + flujo E2E`). Aparecen en la lista después de la primera ejecución.
4. Para `develop` basta con *Require status checks* de los cuatro jobs por servicio.
5. **Orden obligatorio de ramas.** GitHub no puede restringir la rama de origen de un PR, así que lo hace el workflow
   `.github/workflows/ramas.yml`: falla si un PR hacia `master` no viene de `Pruebas`, o si un PR hacia `Pruebas` no
   viene de `develop`. En las reglas de `master` y de `Pruebas`, agregar **`Origen del PR permitido`** a los checks
   obligatorios. Así un PR `develop → master` queda con el botón *Merge* bloqueado.
6. En ambas reglas activar también **Do not allow bypassing the above settings** (en rulesets: no agregar a nadie en
   *Bypass list*) para que ni el dueño del repositorio pueda hacer push directo o fusionar saltándose las pruebas.

## Ciclo de trabajo

```bash
git switch develop && git pull
git switch -c feature/hu-xx-descripcion      # opcional para cambios grandes
# … cambios + pruebas locales …
git commit -m "feat(ms1): …"
git push -u origin feature/hu-xx-descripcion  # PR → develop
```

Cuando `develop` está estable: PR `develop → Pruebas`. Si el E2E pasa y el compañero aprueba: PR `Pruebas → master`.

## Demostración del bloqueo por pruebas (como en la Tarea 2.1)

1. En una rama desde `develop`, romper a propósito una regla, por ejemplo en
   `ms1-cotizacion/src/domain/calculadora-cotizacion.ts` cambiar el IVA de 15 % a 12 %.
2. Abrir el PR hacia `develop`: el job **MS1** falla en «Pruebas unitarias» (el caso obligatorio de $218,50 ya no
   cuadra) y GitHub bloquea el botón *Merge*.
3. Revertir el cambio y hacer push: el check pasa a verde y el PR se puede fusionar.

## Ejecutar lo mismo que el CI en local

```bash
cp .env.example .env                                  # si aún no existe
docker compose --profile test up -d postgres-test     # BD de pruebas (puerto 5433)
cd ms1-cotizacion && npm ci && npm run lint && npm run test:cov && npm run test:int
cd ../ms3-diseno-ia && TEST_PG_URL=postgresql+psycopg://test:test@localhost:5433/cotizatex_test pytest
cd .. && bash scripts/evidencias.sh                   # todas las suites + reportes en docs/evidencias
docker compose up -d --build --wait && python3 scripts/verificar_flujo.py
```
