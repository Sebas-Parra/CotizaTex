import { ConflictoEstadoError } from './errores';

export const EstadoPedido = {
  BORRADOR: 'Borrador',
  POR_REVISAR: 'Por revisar',
  ENVIADA: 'Enviada',
  ACEPTADA: 'Aceptada',
  RECHAZADA: 'Rechazada',
  VENCIDA: 'Vencida',
  APROBADO: 'Aprobado',
  EN_PRODUCCION: 'En producción',
  LISTO: 'Listo',
  ENTREGADO: 'Entregado',
} as const;

export type NombreEstado = (typeof EstadoPedido)[keyof typeof EstadoPedido];

/** Orden de los estados; su posición + 1 es el id_estado sembrado en la BD. */
export const ESTADOS: readonly NombreEstado[] = [
  EstadoPedido.BORRADOR,
  EstadoPedido.POR_REVISAR,
  EstadoPedido.ENVIADA,
  EstadoPedido.ACEPTADA,
  EstadoPedido.RECHAZADA,
  EstadoPedido.VENCIDA,
  EstadoPedido.APROBADO,
  EstadoPedido.EN_PRODUCCION,
  EstadoPedido.LISTO,
  EstadoPedido.ENTREGADO,
];

/** RN-10: transiciones válidas. Cualquier otra se rechaza con 409. */
const TRANSICIONES: ReadonlyMap<NombreEstado, readonly NombreEstado[]> = new Map<NombreEstado, readonly NombreEstado[]>(
  [
    [EstadoPedido.BORRADOR, [EstadoPedido.POR_REVISAR]],
    [EstadoPedido.POR_REVISAR, [EstadoPedido.ENVIADA]],
    [EstadoPedido.ENVIADA, [EstadoPedido.ACEPTADA, EstadoPedido.RECHAZADA, EstadoPedido.VENCIDA]],
    [EstadoPedido.ACEPTADA, [EstadoPedido.APROBADO, EstadoPedido.VENCIDA]],
    [EstadoPedido.APROBADO, [EstadoPedido.EN_PRODUCCION]],
    [EstadoPedido.EN_PRODUCCION, [EstadoPedido.LISTO]],
    [EstadoPedido.LISTO, [EstadoPedido.ENTREGADO]],
    [EstadoPedido.RECHAZADA, []],
    [EstadoPedido.VENCIDA, []],
    [EstadoPedido.ENTREGADO, []],
  ],
);

export function esEstadoValido(valor: string): valor is NombreEstado {
  return (ESTADOS as readonly string[]).includes(valor);
}

export function transicionesDesde(estado: NombreEstado): readonly NombreEstado[] {
  return TRANSICIONES.get(estado) ?? [];
}

export function puedeTransicionar(desde: NombreEstado, hacia: NombreEstado): boolean {
  return transicionesDesde(desde).includes(hacia);
}

export function validarTransicion(desde: NombreEstado, hacia: NombreEstado): void {
  if (!puedeTransicionar(desde, hacia)) {
    throw new ConflictoEstadoError(`Transición inválida: «${desde}» → «${hacia}»`);
  }
}

export function idEstado(estado: NombreEstado): number {
  return ESTADOS.indexOf(estado) + 1;
}

export function estadoPorId(id: number): NombreEstado {
  const estado = ESTADOS[id - 1];
  if (!estado) throw new Error(`id_estado desconocido: ${id}`);
  return estado;
}
