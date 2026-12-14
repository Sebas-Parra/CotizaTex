import { Injectable } from '@nestjs/common';
import { createRemoteJWKSet, JWTPayload, jwtVerify, JWTVerifyGetKey } from 'jose';
import { UsuarioActual } from '../../application/ports';
import { config } from '../config';

export const JWT_VERIFICADOR = Symbol('JwtVerificador');

export interface JwtVerificador {
  verificar(token: string): Promise<UsuarioActual>;
}

export function usuarioDesdeClaims(payload: JWTPayload): UsuarioActual {
  const roles = Array.isArray(payload.roles) ? payload.roles.filter((r): r is string => typeof r === 'string') : [];
  if (typeof payload.sub !== 'string' || roles.length === 0) {
    throw new Error('Token sin sub o roles');
  }
  return { id: payload.sub, email: typeof payload.email === 'string' ? payload.email : '', roles };
}

/**
 * Valida el JWT RS256 localmente con la clave pública publicada por MS2 (JWKS).
 * jose guarda en caché las claves y solo vuelve a consultar MS2 si aparece un kid nuevo.
 */
@Injectable()
export class JoseJwtVerificador implements JwtVerificador {
  private readonly claves: JWTVerifyGetKey;

  constructor(claves?: JWTVerifyGetKey) {
    this.claves =
      claves ?? createRemoteJWKSet(new URL(config.jwksUrl), { cooldownDuration: 30_000, cacheMaxAge: 600_000 });
  }

  async verificar(token: string): Promise<UsuarioActual> {
    const { payload } = await jwtVerify(token, this.claves, { issuer: config.jwtIssuer, algorithms: ['RS256'] });
    return usuarioDesdeClaims(payload);
  }
}
