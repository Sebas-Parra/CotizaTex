import { CallHandler, ExecutionContext, Inject, Injectable, NestInterceptor, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { from, Observable, of } from 'rxjs';
import { catchError, concatMap, map } from 'rxjs/operators';
import { Bitacora, TOKENS, UsuarioActual } from '../../application/ports';

const AUDITAR = 'auditar';
const MAX_DETALLE = 2000;
const CLAVES_ID = ['idPedido', 'idPrenda', 'idZona', 'idEscala'] as const;

export const Auditar = (accion: string, recurso: string) => SetMetadata(AUDITAR, { accion, recurso });

type Meta = { accion: string; recurso: string };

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
            rol: (
              req.usuario?.roles.join(',') || (meta.accion === 'TRANSFERENCIA_ENVIADA' ? 'QR_PUBLICO' : 'ANONIMO')
            ).slice(0, 60),
            idRecurso: idRecurso(respuesta, req.params?.id),
            detalle: construirDetalle(meta.accion, req.body, respuesta, req.params),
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

export function resumir(cuerpo: unknown): Record<string, unknown> | null {
  if (!cuerpo || typeof cuerpo !== 'object' || Object.keys(cuerpo).length === 0) return null;
  const texto = JSON.stringify(cuerpo);
  if (texto.length <= MAX_DETALLE) return cuerpo as Record<string, unknown>;
  return { recortado: true, contenido: texto.slice(0, MAX_DETALLE) };
}

function objeto(valor: unknown): Record<string, unknown> | null {
  return valor && typeof valor === 'object' ? (valor as Record<string, unknown>) : null;
}

function construirDetalle(
  accion: string,
  cuerpo: unknown,
  respuesta: unknown,
  params?: Record<string, string>,
): Record<string, unknown> | null {
  const base = resumir(cuerpo);
  const resp = objeto(respuesta);
  if (!resp) return base;

  if ((accion === 'PRENDA_CREADA' || accion === 'PRENDA_EDITADA') && typeof resp.nombrePrenda === 'string') {
    return { nombrePrenda: resp.nombrePrenda, ...(base ?? {}) };
  }
  if ((accion === 'ZONA_CREADA' || accion === 'ZONA_EDITADA') && typeof resp.nombreZona === 'string') {
    return { nombreZona: resp.nombreZona, ...(base ?? {}) };
  }
  if ((accion === 'ESCALA_CREADA' || accion === 'ESCALA_EDITADA') && resp.cantidadMinima !== undefined) {
    return { rango: `${resp.cantidadMinima}–${resp.cantidadMaxima}`, ...(base ?? {}) };
  }
  if (accion === 'COTIZACION_ACEPTADA' || accion === 'COTIZACION_ENVIADA' || accion === 'COTIZACION_RECHAZADA') {
    if (resp.total !== undefined) {
      return {
        total: resp.total,
        ...(resp.anticipoMinimo !== undefined ? { anticipoMinimo: resp.anticipoMinimo } : {}),
      };
    }
  }
  if (accion === 'VENCIMIENTO_MANUAL') {
    return {
      revisados: typeof resp.revisados === 'number' ? resp.revisados : 0,
      vencidos: Array.isArray(resp.vencidos) ? resp.vencidos.length : 0,
    };
  }
  if ((accion === 'PAGO_VERIFICADO' || accion === 'PAGO_RECHAZADO') && Array.isArray(resp.pagos)) {
    const idPago = params?.idPago;
    const encontrado = resp.pagos.find((p) => objeto(p)?.idPago === idPago);
    const pagoObj = objeto(encontrado);
    if (pagoObj) {
      return {
        tipo: pagoObj.tipo,
        medio: pagoObj.medio,
        monto: pagoObj.monto,
        ...(pagoObj.referencia ? { referencia: pagoObj.referencia } : {}),
      };
    }
  }
  if (accion === 'TRANSFERENCIA_ENVIADA') {
    const pagoObj = objeto(resp.pago);
    if (pagoObj) {
      return {
        tipo: pagoObj.tipo,
        medio: pagoObj.medio ?? 'TRANSFERENCIA',
        monto: pagoObj.monto,
        ...(pagoObj.referencia ? { referencia: pagoObj.referencia } : {}),
      };
    }
  }
  if (accion === 'CUENTA_PAGO_EDITADA') {
    return {
      banco: resp.banco,
      titular: resp.titular,
      numeroCuenta: resp.numeroCuenta,
    };
  }
  return base;
}
