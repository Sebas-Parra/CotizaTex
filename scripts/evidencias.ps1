# Genera las evidencias de calidad en Windows (PowerShell 7+). Equivalente a scripts/evidencias.sh
# Uso: pwsh ./scripts/evidencias.ps1   (requiere Docker Desktop, Node 20+ y Python 3.12)
$ErrorActionPreference = 'Continue'
$Raiz = Resolve-Path (Join-Path $PSScriptRoot '..')
$Ev1 = Join-Path $Raiz 'docs/evidencias/ms1'
$Ev23 = Join-Path $Raiz 'docs/evidencias/ms2-ms3'
New-Item -ItemType Directory -Force -Path $Ev1, $Ev23 | Out-Null
$env:FORCE_COLOR = '0'; $env:NO_COLOR = '1'; $env:CI = 'true'
$Fallos = 0

function Paso($t) { Write-Host "`n==> $t" -ForegroundColor Yellow }
function Registrar($codigo, $t) {
  if ($codigo -ne 0) { Write-Host "   x $t (código $codigo)" -ForegroundColor Red; $script:Fallos++ }
  else { Write-Host "   ok $t" -ForegroundColor Green }
}

Paso 'Levantando postgres-test (perfil test)'
docker compose -f (Join-Path $Raiz 'docker-compose.yml') --profile test up -d postgres-test | Out-Null
for ($i = 0; $i -lt 30; $i++) {
  if ((docker compose -f (Join-Path $Raiz 'docker-compose.yml') ps postgres-test --format '{{.Health}}') -match 'healthy') { break }
  Start-Sleep -Seconds 2
}

Push-Location (Join-Path $Raiz 'ms1-cotizacion')
if (-not (Test-Path node_modules)) { npm ci --no-audit --no-fund }
npx prisma generate | Out-Null

Paso 'MS1 · tsc --noEmit'
npx tsc --noEmit -p tsconfig.json *> (Join-Path $Ev1 'tsc.txt'); Registrar $LASTEXITCODE 'tsc'

Paso 'MS1 · ESLint (+security) y Prettier'
npm run --silent lint:report *> (Join-Path $Ev1 'eslint.txt'); Registrar $LASTEXITCODE 'eslint'
npx prettier --check "{src,test}/**/*.ts" *>> (Join-Path $Ev1 'eslint.txt'); Registrar $LASTEXITCODE 'prettier'

Paso 'MS1 · pruebas unitarias con cobertura'
npm run --silent test:cov -- --verbose *> (Join-Path $Ev1 'unitarias.txt'); Registrar $LASTEXITCODE 'unitarias'

Paso 'MS1 · pruebas de integración'
npm run --silent test:int -- --verbose *> (Join-Path $Ev1 'integracion.txt'); Registrar $LASTEXITCODE 'integración'
Pop-Location

Paso 'MS2 · JUnit 5 (Maven en contenedor)'
docker run --rm -v "$(Join-Path $Raiz 'ms2-auth'):/app" -v cotizatex-m2:/root/.m2 -w /app maven:3.9-eclipse-temurin-21 `
  sh -c 'mvn -B -q test -Dstyle.color=never; s=$?; cat target/surefire-reports/*.txt; exit $s' *> (Join-Path $Ev23 'ms2-junit.txt')
Registrar $LASTEXITCODE 'ms2'

Paso 'MS3 · pytest'
Push-Location (Join-Path $Raiz 'ms3-diseno-ia')
if (-not (Test-Path .venv)) { py -3.12 -m venv .venv; .\.venv\Scripts\pip install -q -r requirements-dev.txt }
$puerto = if ($env:POSTGRES_TEST_HOST_PORT) { $env:POSTGRES_TEST_HOST_PORT } else { '5433' }
$env:TEST_PG_URL = "postgresql+psycopg://test:test@localhost:$puerto/cotizatex_test"
.\.venv\Scripts\python -m pytest -v -p no:cacheprovider *> (Join-Path $Ev23 'ms3-pytest.txt'); Registrar $LASTEXITCODE 'ms3'
Pop-Location

if ($Fallos -eq 0) { Write-Host "`nTodas las evidencias se generaron correctamente." -ForegroundColor Green }
else { Write-Host "`nHubo $Fallos paso(s) con fallos." -ForegroundColor Red }
exit $Fallos
