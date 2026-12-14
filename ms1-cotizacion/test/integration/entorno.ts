/** BD de pruebas: servicio postgres-test del docker-compose (perfil "test"), puerto 5433. */
export const URL_BD_PRUEBA =
  process.env.TEST_DATABASE_URL ?? 'postgresql://test:test@localhost:5433/cotizatex_test?schema=cotizacion';
