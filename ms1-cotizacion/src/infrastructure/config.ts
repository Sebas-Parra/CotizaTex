/** Configuración leída del entorno (ver .env.example en la raíz del monorepo). */
export const config = {
  puerto: Number(process.env.PORT ?? 3001),
  jwksUrl: process.env.JWKS_URL ?? 'http://localhost:8081/api/auth/.well-known/jwks.json',
  jwtIssuer: process.env.JWT_ISSUER ?? 'cotizatex-auth',
  authInternalUrl: process.env.AUTH_INTERNAL_URL ?? 'http://localhost:8081/api/auth',
  internalApiKey: process.env.INTERNAL_API_KEY ?? '',
  smtpHost: process.env.SMTP_HOST ?? 'localhost',
  smtpPort: Number(process.env.SMTP_PORT ?? 1025),
  mailFrom: process.env.MAIL_FROM ?? 'no-reply@cotizatex.local',
  appUrl: process.env.APP_URL ?? 'http://localhost:8080',
  zonaHoraria: process.env.ZONA_HORARIA ?? 'America/Guayaquil',
};
