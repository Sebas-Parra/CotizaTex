import { Dinero, tieneMaxDosDecimales } from './dinero';
import { ValidacionError } from './errores';

export interface Prenda {
  idPrenda: number;
  nombrePrenda: string;
  precioBase: Dinero;
  estado: boolean;
}

export interface ZonaImpresion {
  idZona: number;
  nombreZona: string;
  recargoPrecio: Dinero;
  estado: boolean;
}

export interface EscalaDescuento {
  idEscala: number;
  cantidadMinima: number;
  cantidadMaxima: number;
  porcentaje: Dinero;
  estado: boolean;
}

export interface Catalogo {
  prendas: Prenda[];
  zonas: ZonaImpresion[];
  escalas: EscalaDescuento[];
}

export function validarNombre(nombre: string | undefined, campo: string): string {
  const limpio = (nombre ?? '').trim();
  if (limpio.length === 0 || limpio.length > 100) {
    throw new ValidacionError(`${campo} es obligatorio (máximo 100 caracteres)`);
  }
  return limpio;
}

export function validarPrecioBase(precio: Dinero): void {
  if (precio.lte(0) || !tieneMaxDosDecimales(precio)) {
    throw new ValidacionError('El precio base debe ser mayor a 0 y tener máximo 2 decimales');
  }
}

export function validarRecargo(recargo: Dinero): void {
  if (recargo.lt(0) || !tieneMaxDosDecimales(recargo)) {
    throw new ValidacionError('El recargo no puede ser negativo y debe tener máximo 2 decimales');
  }
}

export function validarEscala(e: Pick<EscalaDescuento, 'cantidadMinima' | 'cantidadMaxima' | 'porcentaje'>): void {
  if (!Number.isInteger(e.cantidadMinima) || !Number.isInteger(e.cantidadMaxima) || e.cantidadMinima < 1) {
    throw new ValidacionError('Las cantidades de la escala deben ser enteros mayores o iguales a 1');
  }
  if (e.cantidadMaxima < e.cantidadMinima) {
    throw new ValidacionError('La cantidad máxima debe ser mayor o igual a la mínima');
  }
  if (e.porcentaje.lt(0) || e.porcentaje.gt(100) || !tieneMaxDosDecimales(e.porcentaje)) {
    throw new ValidacionError('El porcentaje debe estar entre 0 y 100');
  }
}

/** Dos escalas activas no pueden cubrir la misma cantidad. */
export function escalasSeSolapan(
  a: Pick<EscalaDescuento, 'cantidadMinima' | 'cantidadMaxima'>,
  b: Pick<EscalaDescuento, 'cantidadMinima' | 'cantidadMaxima'>,
): boolean {
  return a.cantidadMinima <= b.cantidadMaxima && b.cantidadMinima <= a.cantidadMaxima;
}
