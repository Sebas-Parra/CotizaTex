/** Configuración leída del entorno (ver .env.example en la raíz del monorepo). */
export const config = {
  puerto: Number(process.env.PORT ?? 3001),
  jwksUrl: process.env.JWKS_URL ?? 'http://localhost:8081/api/auth/.well-known/jwks.json',
  jwtIssuer: process.env.JWT_ISSUER ?? 'cotizatex-auth',
  authInternalUrl: process.env.AUTH_INTERNAL_URL ?? 'http://localhost:8081/api/auth',
  disenoUrl: process.env.DISENO_URL ?? 'http://localhost:8000/api/diseno',
  internalApiKey: process.env.INTERNAL_API_KEY ?? '',
  smtpHost: process.env.SMTP_HOST ?? 'localhost',
  smtpPort: Number(process.env.SMTP_PORT ?? 1025),
  mailFrom: process.env.MAIL_FROM ?? 'no-reply@cotizatex.local',
  appUrl: process.env.APP_URL ?? 'http://localhost:8080',
  /** Intentos de envío de cada correo antes de registrarlo como fallido en la bitácora. */
  correoIntentos: Number(process.env.CORREO_INTENTOS ?? 3),
  correoEsperaMs: Number(process.env.CORREO_ESPERA_MS ?? 1000),
  zonaHoraria: process.env.ZONA_HORARIA ?? 'America/Guayaquil',
};
