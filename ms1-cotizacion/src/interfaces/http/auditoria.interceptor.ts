import { CallHandler, ExecutionContext, Inject, Injectable, NestInterceptor, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { from, Observable, of } from 'rxjs';
import { catchError, concatMap, map } from 'rxjs/operators';
import { Bitacora, TOKENS, UsuarioActual } from '../../application/ports';

const AUDITAR = 'auditar';
const MAX_DETALLE = 2000;
/** Claves de la respuesta que identifican el recurso afectado. */
const CLAVES_ID = ['idPedido', 'idPrenda', 'idZona', 'idEscala'] as const;

/** Marca el endpoint como acción sensible (política de seguridad n.º 9). */
export const Auditar = (accion: string, recurso: string) => SetMetadata(AUDITAR, { accion, recurso });

type Meta = { accion: string; recurso: string };

/**
 * Registra en la bitácora cada acción marcada con @Auditar que termina bien.
 * Guarda quién (usuario y rol), cuándo, sobre qué recurso y los datos enviados
 * (recortados). Si la acción falla, no se registra nada.
 */
@Injectable()
export class AuditoriaInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    @Inject(TOKENS.Bitacora) private readonly bitacora: Bitacora,
  ) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const meta = this.reflector.get<Meta | undefined>(AUDITAR, ctx.getHandler());
    if (!meta) return next.handle();
    const req = ctx.switchToHttp().getRequest<Request & { usuario?: UsuarioActual }>();

    return next.handle().pipe(
      concatMap((respuesta) =>
        from(
          this.bitacora.registrar({
            accion: meta.accion,
            recurso: meta.recurso,
            idUsuario: req.usuario?.id ?? null,
            rol: req.usuario?.roles.join(',') || 'ANONIMO',
            idRecurso: idRecurso(respuesta, req.params?.id),
            detalle: resumir(req.body),
          }),
        ).pipe(
          catchError(() => of(undefined)),
          map(() => respuesta),
        ),
      ),
    );
  }
}

function idRecurso(respuesta: unknown, idRuta?: string): string | null {
  if (respuesta && typeof respuesta === 'object') {
    const campos = new Map(Object.entries(respuesta));
    for (const clave of CLAVES_ID) {
      const v = campos.get(clave);
      if (typeof v === 'string' || typeof v === 'number') return String(v);
    }
  }
  return idRuta ?? null;
}

/** Copia el cuerpo de la petición, recortado para no llenar la tabla. */
export function resumir(cuerpo: unknown): Record<string, unknown> | null {
  if (!cuerpo || typeof cuerpo !== 'object' || Object.keys(cuerpo).length === 0) return null;
  const texto = JSON.stringify(cuerpo);
  if (texto.length <= MAX_DETALLE) return cuerpo as Record<string, unknown>;
  return { recortado: true, contenido: texto.slice(0, MAX_DETALLE) };
}
