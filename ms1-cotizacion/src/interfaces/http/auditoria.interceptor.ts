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

type Detalle = Record<string, unknown>;
type ArmadorDetalle = (resp: Detalle, base: Detalle | null, params?: Record<string, string>) => Detalle | null;

const conBase = (extra: Detalle, base: Detalle | null): Detalle => ({ ...extra, ...(base ?? {}) });

function datosPago(pago: Detalle, medioPorDefecto?: string): Detalle {
  return {
    tipo: pago.tipo,
    medio: pago.medio ?? medioPorDefecto,
    monto: pago.monto,
    ...(pago.referencia ? { referencia: pago.referencia } : {}),
  };
}

const conNombrePrenda: ArmadorDetalle = (r, b) =>
  typeof r.nombrePrenda === 'string' ? conBase({ nombrePrenda: r.nombrePrenda }, b) : null;
const conNombreZona: ArmadorDetalle = (r, b) =>
  typeof r.nombreZona === 'string' ? conBase({ nombreZona: r.nombreZona }, b) : null;
const conRango: ArmadorDetalle = (r, b) =>
  r.cantidadMinima === undefined ? null : conBase({ rango: `${r.cantidadMinima}–${r.cantidadMaxima}` }, b);
const conTotales: ArmadorDetalle = (r) => {
  if (r.total === undefined) return null;
  return { total: r.total, ...(r.anticipoMinimo === undefined ? {} : { anticipoMinimo: r.anticipoMinimo }) };
};
const conPagoDeLista: ArmadorDetalle = (r, _b, params) => {
  if (!Array.isArray(r.pagos)) return null;
  const pago = objeto(r.pagos.find((p) => objeto(p)?.idPago === params?.idPago));
  return pago ? datosPago(pago) : null;
};

/** Datos útiles por acción; si el armador devuelve null se guarda el cuerpo de la petición. */
const ARMADORES: Record<string, ArmadorDetalle> = {
  PRENDA_CREADA: conNombrePrenda,
  PRENDA_EDITADA: conNombrePrenda,
  ZONA_CREADA: conNombreZona,
  ZONA_EDITADA: conNombreZona,
  ESCALA_CREADA: conRango,
  ESCALA_EDITADA: conRango,
  COTIZACION_ACEPTADA: conTotales,
  COTIZACION_ENVIADA: conTotales,
  COTIZACION_RECHAZADA: conTotales,
  VENCIMIENTO_MANUAL: (r) => ({
    revisados: typeof r.revisados === 'number' ? r.revisados : 0,
    vencidos: Array.isArray(r.vencidos) ? r.vencidos.length : 0,
  }),
  PAGO_VERIFICADO: conPagoDeLista,
  PAGO_RECHAZADO: conPagoDeLista,
  TRANSFERENCIA_ENVIADA: (r) => {
    const pago = objeto(r.pago);
    return pago ? datosPago(pago, 'TRANSFERENCIA') : null;
  },
  CUENTA_PAGO_EDITADA: (r) => ({ banco: r.banco, titular: r.titular, numeroCuenta: r.numeroCuenta }),
};

function construirDetalle(
  accion: string,
  cuerpo: unknown,
  respuesta: unknown,
  params?: Record<string, string>,
): Detalle | null {
  const base = resumir(cuerpo);
  const resp = objeto(respuesta);
  const armador = new Map(Object.entries(ARMADORES)).get(accion);
  if (!resp || !armador) return base;
  return armador(resp, base, params) ?? base;
}
