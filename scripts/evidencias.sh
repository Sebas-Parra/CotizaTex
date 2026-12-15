#!/usr/bin/env bash
# Genera las evidencias de calidad: análisis estático, pruebas unitarias con cobertura
# e integración de MS1, más las pruebas de MS2 (JUnit 5) y MS3 (pytest).
# Uso: ./scripts/evidencias.sh   (requiere Docker, Node 20+ y Python 3.12)
set -uo pipefail

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
EV1="$RAIZ/docs/evidencias/ms1"
EV23="$RAIZ/docs/evidencias/ms2-ms3"
mkdir -p "$EV1" "$EV23"
export FORCE_COLOR=0 NO_COLOR=1 CI=true
FALLOS=0

paso() { printf '\n\033[1;33m==> %s\033[0m\n' "$1"; }
registrar() { if [ "$1" -ne 0 ]; then echo "   ✗ $2 (código $1)"; FALLOS=$((FALLOS + 1)); else echo "   ✓ $2"; fi; }

paso "Levantando postgres-test (perfil test)"
docker compose -f "$RAIZ/docker-compose.yml" --profile test up -d postgres-test >/dev/null
for _ in $(seq 1 30); do
  docker compose -f "$RAIZ/docker-compose.yml" ps postgres-test --format '{{.Health}}' | grep -q healthy && break
  sleep 2
done

cd "$RAIZ/ms1-cotizacion"
[ -d node_modules ] || npm ci --no-audit --no-fund
npx prisma generate >/dev/null

paso "MS1 · tsc --noEmit"
{ echo "# tsc --noEmit · $(date -Iseconds)"; npx tsc --noEmit -p tsconfig.json && echo "Sin errores de tipos."; } >"$EV1/tsc.txt" 2>&1
registrar $? "tsc"

paso "MS1 · ESLint (+security) y Prettier"
npm run --silent lint:report >"$EV1/eslint.txt" 2>&1
registrar $? "eslint → docs/evidencias/ms1/eslint-report.html"
npx prettier --check "{src,test}/**/*.ts" >>"$EV1/eslint.txt" 2>&1
registrar $? "prettier"

paso "MS1 · pruebas unitarias con cobertura (umbral 70 % en domain y application)"
npm run --silent test:cov -- --verbose >"$EV1/unitarias.txt" 2>&1
registrar $? "unitarias → docs/evidencias/ms1/coverage/index.html"

paso "MS1 · pruebas de integración (PostgreSQL real)"
npm run --silent test:int -- --verbose >"$EV1/integracion.txt" 2>&1
registrar $? "integración → docs/evidencias/ms1/integracion.txt"

paso "MS2 · JUnit 5 (Maven en contenedor con Java 21)"
docker run --rm -v "$RAIZ/ms2-auth":/app -v cotizatex-m2:/root/.m2 -w /app maven:3.9-eclipse-temurin-21 \
  sh -c 'mvn -B -q test -Dstyle.color=never; s=$?; cat target/surefire-reports/*.txt; chown -R '"$(id -u):$(id -g)"' target; exit $s' \
  >"$EV23/ms2-junit.txt" 2>&1
registrar $? "ms2 → docs/evidencias/ms2-ms3/ms2-junit.txt"

paso "MS3 · pytest"
cd "$RAIZ/ms3-diseno-ia"
[ -d .venv ] || { python3.12 -m venv .venv && .venv/bin/pip install -q -r requirements-dev.txt; }
TEST_PG_URL="postgresql+psycopg://test:test@localhost:${POSTGRES_TEST_HOST_PORT:-5433}/cotizatex_test" \
  .venv/bin/python -m pytest -v -p no:cacheprovider >"$EV23/ms3-pytest.txt" 2>&1
registrar $? "ms3 → docs/evidencias/ms2-ms3/ms3-pytest.txt"

paso "Resumen"
grep -E "^Tests:|All files" "$EV1/unitarias.txt" | sed 's/^/   unitarias: /'
grep -E "^Tests:" "$EV1/integracion.txt" | sed 's/^/   integración: /'
awk -F'[ ,]+' '/^Tests run:/ {t+=$3; f+=$5; e+=$7} END {printf "   ms2: %d pruebas, %d fallos, %d errores\n", t, f, e}' "$EV23/ms2-junit.txt"
tail -1 "$EV23/ms3-pytest.txt" | sed 's/^/   ms3: /'
[ "$FALLOS" -eq 0 ] && echo "Todas las evidencias se generaron correctamente." || echo "Hubo $FALLOS paso(s) con fallos."
exit "$FALLOS"
