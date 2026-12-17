import { execSync } from 'node:child_process';
import { URL_BD_PRUEBA } from './entorno';

export default async function globalSetup(): Promise<void> {
  process.env.DATABASE_URL = URL_BD_PRUEBA;
  execSync('npx prisma migrate reset --force --skip-seed --skip-generate', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: URL_BD_PRUEBA },
  });
}
