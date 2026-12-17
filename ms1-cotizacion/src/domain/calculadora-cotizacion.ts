import { Catalogo, EscalaDescuento, Prenda, ZonaImpresion } from './catalogo';
import { CERO, Dinero, dinero, redondear, sumar } from './dinero';
import { ReglaNegocioError, ValidacionError } from './errores';

export const TASA_IVA = dinero('0.15');
export const PORCENTAJE_ANTICIPO = dinero('0.5');
export const MAX_CANTIDAD_POR_LINEA = 10000;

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

export function calcularPrecioUnitario(prenda: Prenda, zonas: ZonaImpresion[]): Dinero {
  return redondear(prenda.precioBase.plus(sumar(zonas.map((z) => z.recargoPrecio))));
}

export function porcentajeDescuento(cantidadTotal: number, escalas: EscalaDescuento[]): Dinero {
  const escala = escalas.find(
    (e) => e.estado && cantidadTotal >= e.cantidadMinima && cantidadTotal <= e.cantidadMaxima,
  );
  return escala ? escala.porcentaje : CERO;
}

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
