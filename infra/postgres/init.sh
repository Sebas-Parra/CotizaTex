#!/bin/bash
# Crea un esquema y un usuario de BD por microservicio.
# Cada usuario solo tiene permisos sobre su propio esquema.
set -euo pipefail

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
  REVOKE ALL ON SCHEMA public FROM PUBLIC;

  CREATE ROLE ms_auth LOGIN PASSWORD '${MS2_DB_PASSWORD}';
  CREATE ROLE ms_cotizacion LOGIN PASSWORD '${MS1_DB_PASSWORD}';
  CREATE ROLE ms_diseno LOGIN PASSWORD '${MS3_DB_PASSWORD}';

  CREATE SCHEMA auth AUTHORIZATION ms_auth;
  CREATE SCHEMA cotizacion AUTHORIZATION ms_cotizacion;
  CREATE SCHEMA diseno AUTHORIZATION ms_diseno;

  ALTER ROLE ms_auth SET search_path = auth;
  ALTER ROLE ms_cotizacion SET search_path = cotizacion;
  ALTER ROLE ms_diseno SET search_path = diseno;

  -- Prisma necesita crear una BD "sombra" solo en desarrollo; en contenedor usamos migrate deploy.
  REVOKE ALL ON SCHEMA auth FROM PUBLIC;
  REVOKE ALL ON SCHEMA cotizacion FROM PUBLIC;
  REVOKE ALL ON SCHEMA diseno FROM PUBLIC;
EOSQL
