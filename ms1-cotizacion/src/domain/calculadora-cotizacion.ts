import { Catalogo, EscalaDescuento, Prenda, ZonaImpresion } from './catalogo';
import { CERO, Dinero, dinero, redondear, sumar } from './dinero';
import { ReglaNegocioError, ValidacionError } from './errores';

/** RN-04: IVA del 15 %. */
export const TASA_IVA = dinero('0.15');
/** RN-08: el anticipo mínimo es el 50 % del total. */
export const PORCENTAJE_ANTICIPO = dinero('0.5');
export const MAX_CANTIDAD_POR_LINEA = 10000;

/**
 * RN-05: lo único que el cliente puede enviar. Cualquier precio o total
 * que venga en la petición no forma parte de este tipo y se descarta.
 */
export interface LineaSolicitada {
  idPrenda: number;
  color: string;
  talla: string;
  cantidad: number;
  zonas: number[];
}

export interface ZonaLinea {
  idZona: number;
  nombreZona: string;
  recargoPrecio: Dinero;
}

export interface LineaCalculada {
  idPrenda: number;
  nombrePrenda: string;
  color: string;
  talla: string;
  cantidad: number;
  zonas: ZonaLinea[];
  precioUnitario: Dinero;
  subtotalLinea: Dinero;
}

export interface Totales {
  subtotal: Dinero;
  porcentajeDescuento: Dinero;
  descuento: Dinero;
  baseImponible: Dinero;
  iva: Dinero;
  total: Dinero;
  anticipoMinimo: Dinero;
}

export interface ResultadoCotizacion extends Totales {
  lineas: LineaCalculada[];
  cantidadTotal: number;
}

/** RN-01: precio_unitario = precio_base + Σ recargo_precio de las zonas elegidas. */
export function calcularPrecioUnitario(prenda: Prenda, zonas: ZonaImpresion[]): Dinero {
  return redondear(prenda.precioBase.plus(sumar(zonas.map((z) => z.recargoPrecio))));
}

/** RN-03: porcentaje de la escala activa cuyo rango contiene la cantidad total (0 si ninguna). */
export function porcentajeDescuento(cantidadTotal: number, escalas: EscalaDescuento[]): Dinero {
  const escala = escalas.find(
    (e) => e.estado && cantidadTotal >= e.cantidadMinima && cantidadTotal <= e.cantidadMaxima,
  );
  return escala ? escala.porcentaje : CERO;
}

/** RN-02 a RN-04 sobre un subtotal ya calculado. */
export function calcularTotales(subtotal: Dinero, porcentaje: Dinero): Totales {
  const descuento = redondear(subtotal.times(porcentaje).dividedBy(100));
  const baseImponible = subtotal.minus(descuento);
  const iva = redondear(baseImponible.times(TASA_IVA));
  const total = redondear(baseImponible.plus(iva));
  return {
    subtotal: redondear(subtotal),
    porcentajeDescuento: porcentaje,
    descuento,
    baseImponible: redondear(baseImponible),
    iva,
    total,
    anticipoMinimo: calcularAnticipoMinimo(total),
  };
}

export function calcularAnticipoMinimo(total: Dinero): Dinero {
  return redondear(total.times(PORCENTAJE_ANTICIPO));
}

/** RN-05: cantidades enteras ≥ 1; si no, error de validación (HTTP 400). */
export function validarCantidad(cantidad: unknown): asserts cantidad is number {
  if (typeof cantidad !== 'number' || !Number.isInteger(cantidad) || cantidad < 1) {
    throw new ValidacionError('La cantidad debe ser un número entero mayor o igual a 1');
  }
  if (cantidad > MAX_CANTIDAD_POR_LINEA) {
    throw new ValidacionError(`La cantidad por talla no puede superar ${MAX_CANTIDAD_POR_LINEA}`);
  }
}

function validarTexto(valor: unknown, campo: string, max: number): string {
  if (typeof valor !== 'string' || valor.trim().length === 0 || valor.trim().length > max) {
    throw new ValidacionError(`${campo} es obligatorio (máximo ${max} caracteres)`);
  }
  return valor.trim();
}

function resolverZonas(ids: number[], catalogo: ZonaImpresion[]): ZonaImpresion[] {
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new ValidacionError('Elige al menos una zona de estampado');
  }
  return [...new Set(ids)].map((id) => {
    const zona = catalogo.find((z) => z.idZona === id);
    if (!zona || !zona.estado) {
      throw new ReglaNegocioError(`La zona de impresión ${id} no está disponible`);
    }
    return zona;
  });
}

/**
 * Calcula la cotización completa en el servidor (RF-01).
 * El diseño (IA o subido) y su tamaño NO intervienen en el precio (RN-02).
 */
export function calcularCotizacion(lineas: LineaSolicitada[], catalogo: Catalogo): ResultadoCotizacion {
  if (!Array.isArray(lineas) || lineas.length === 0) {
    throw new ValidacionError('El pedido debe tener al menos una línea');
  }

  const calculadas: LineaCalculada[] = lineas.map((linea) => {
    validarCantidad(linea.cantidad);
    const color = validarTexto(linea.color, 'El color', 30);
    const talla = validarTexto(linea.talla, 'La talla', 5).toUpperCase();
    const prenda = catalogo.prendas.find((p) => p.idPrenda === linea.idPrenda);
    if (!prenda || !prenda.estado) {
      throw new ReglaNegocioError(`La prenda ${linea.idPrenda} no está disponible`);
    }
    const zonas = resolverZonas(linea.zonas, catalogo.zonas);
    const precioUnitario = calcularPrecioUnitario(prenda, zonas);
    return {
      idPrenda: prenda.idPrenda,
      nombrePrenda: prenda.nombrePrenda,
      color,
      talla,
      cantidad: linea.cantidad,
      zonas: zonas.map((z) => ({ idZona: z.idZona, nombreZona: z.nombreZona, recargoPrecio: z.recargoPrecio })),
      precioUnitario,
      subtotalLinea: redondear(precioUnitario.times(linea.cantidad)),
    };
  });

  const cantidadTotal = calculadas.reduce((acc, l) => acc + l.cantidad, 0);
  const subtotal = sumar(calculadas.map((l) => l.subtotalLinea));
  const totales = calcularTotales(subtotal, porcentajeDescuento(cantidadTotal, catalogo.escalas));
  return { lineas: calculadas, cantidadTotal, ...totales };
}
