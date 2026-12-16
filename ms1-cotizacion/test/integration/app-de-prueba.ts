import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createLocalJWKSet, exportJWK, generateKeyPair, KeyLike, SignJWT } from 'jose';
import { Notificador, Reloj, TOKENS } from '../../src/application/ports';
import { JoseJwtVerificador, JWT_VERIFICADOR } from '../../src/infrastructure/auth/jwt-verificador';
import { config } from '../../src/infrastructure/config';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import { sembrar } from '../../src/infrastructure/prisma/seed';
import { URL_BD_PRUEBA } from './entorno';

process.env.DATABASE_URL = URL_BD_PRUEBA;

export const IDS = {
  cliente: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  otroCliente: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  admin: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  produccion: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
};

export class RelojControlable implements Reloj {
  desplazamientoMs = 0;
  ahora(): Date {
    return new Date(Date.now() + this.desplazamientoMs);
  }
  avanzarDias(dias: number): void {
    this.desplazamientoMs += dias * 24 * 60 * 60 * 1000;
  }
}

export interface Contexto {
  app: INestApplication;
  prisma: PrismaService;
  reloj: RelojControlable;
  notificador: jest.Mocked<Notificador>;
  /** Doble de MS3: por defecto todo pedido tiene diseños. */
  disenos: { tieneDisenos: jest.Mock };
  token: (
    sub: string,
    roles: string[],
    opciones?: { clave?: KeyLike; issuer?: string; expira?: string },
  ) => Promise<string>;
  claveAjena: KeyLike;
}

/**
 * Levanta MS1 completo (controladores, guard, Prisma real) cambiando solo:
 * - el verificador JWT, que usa una clave RSA de prueba en vez del JWKS remoto de MS2;
 * - el notificador de correo (se espía) y el reloj (para simular el paso de los días).
 */
export async function crearApp(): Promise<Contexto> {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const { privateKey: claveAjena } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'clave-prueba', alg: 'RS256' };
  const reloj = new RelojControlable();
  const disenos = { tieneDisenos: jest.fn().mockResolvedValue(true) };
  const notificador: jest.Mocked<Notificador> = {
    cotizacionEnviada: jest.fn().mockResolvedValue(undefined),
    cotizacionVencida: jest.fn().mockResolvedValue(undefined),
    pedidoListo: jest.fn().mockResolvedValue(undefined),
  };

  // Importación diferida: AppModule lee DATABASE_URL al instanciar Prisma.
  const { AppModule } = await import('../../src/app.module');
  const { configurarApp } = await import('../../src/configurar-app');
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(JWT_VERIFICADOR)
    .useValue(new JoseJwtVerificador(createLocalJWKSet({ keys: [jwk] })))
    .overrideProvider(TOKENS.Notificador)
    .useValue(notificador)
    .overrideProvider(TOKENS.Reloj)
    .useValue(reloj)
    .overrideProvider(TOKENS.VerificadorDisenos)
    .useValue(disenos)
    .compile();

  const app = moduleRef.createNestApplication({ logger: false });
  configurarApp(app);
  await app.init();
  const prisma = app.get(PrismaService);
  await sembrar(prisma);

  const token: Contexto['token'] = (sub, roles, o = {}) =>
    new SignJWT({ roles, email: `${sub.slice(0, 4)}@prueba.local` })
      .setProtectedHeader({ alg: 'RS256', kid: 'clave-prueba' })
      .setSubject(sub)
      .setIssuer(o.issuer ?? config.jwtIssuer)
      .setIssuedAt()
      .setExpirationTime(o.expira ?? '1h')
      .sign(o.clave ?? privateKey);

  return { app, prisma, reloj, notificador, disenos, token, claveAjena };
}
