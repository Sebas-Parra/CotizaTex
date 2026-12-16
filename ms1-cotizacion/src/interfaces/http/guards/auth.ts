import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { Rol, UsuarioActual } from '../../../application/ports';
import { JWT_VERIFICADOR, JwtVerificador } from '../../../infrastructure/auth/jwt-verificador';

const ES_PUBLICO = 'esPublico';
const ROLES_KEY = 'roles';

/** Marca un endpoint como público (sin token). */
export const Publico = () => SetMetadata(ES_PUBLICO, true);
/** Restringe el endpoint a los roles indicados. */
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES_KEY, roles);

type RequestConUsuario = Request & { usuario?: UsuarioActual };

export const Usuario = createParamDecorator((_: unknown, ctx: ExecutionContext): UsuarioActual => {
  return ctx.switchToHttp().getRequest<RequestConUsuario>().usuario as UsuarioActual;
});

/** Guard global: valida el JWT (401) y luego el rol (403). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(JWT_VERIFICADOR) private readonly verificador: JwtVerificador,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const objetivos = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(ES_PUBLICO, objetivos)) return true;

    const req = ctx.switchToHttp().getRequest<RequestConUsuario>();
    const [tipo, token] = (req.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) throw new UnauthorizedException('Falta el token de acceso');
    try {
      req.usuario = { ...(await this.verificador.verificar(token)), token };
    } catch {
      throw new UnauthorizedException('Token inválido o expirado');
    }

    const requeridos = this.reflector.getAllAndOverride<Rol[] | undefined>(ROLES_KEY, objetivos);
    if (requeridos?.length && !requeridos.some((r) => req.usuario?.roles.includes(r))) {
      throw new ForbiddenException('No tienes permisos para esta acción');
    }
    return true;
  }
}
