import Decimal from 'decimal.js';

/** Aritmética monetaria exacta (nunca float). Redondeo comercial HALF_UP a 2 decimales. */
export const Dec = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Dinero = Decimal;

export const CERO: Dinero = new Dec(0);

export function dinero(valor: Decimal.Value): Dinero {
  return new Dec(valor);
}

export function redondear(valor: Dinero): Dinero {
  return new Dec(valor).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function sumar(valores: Dinero[]): Dinero {
  return valores.reduce((acc, v) => acc.plus(v), CERO);
}

/** true si el valor tiene como máximo dos decimales. */
export function tieneMaxDosDecimales(valor: Dinero): boolean {
  return valor.decimalPlaces() <= 2;
}
