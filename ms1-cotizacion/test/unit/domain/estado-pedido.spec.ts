import { ConflictoEstadoError } from '../../../src/domain/errores';
import {
  ESTADOS,
  EstadoPedido as E,
  esEstadoValido,
  estadoPorId,
  idEstado,
  NombreEstado,
  puedeTransicionar,
  transicionesDesde,
  validarTransicion,
} from '../../../src/domain/estado-pedido';

describe('RN-10 transiciones de estado del pedido', () => {
  const validas: Array<[NombreEstado, NombreEstado]> = [
    [E.BORRADOR, E.POR_REVISAR],
    [E.POR_REVISAR, E.ENVIADA],
    [E.ENVIADA, E.ACEPTADA],
    [E.ENVIADA, E.RECHAZADA],
    [E.ENVIADA, E.VENCIDA],
    [E.ACEPTADA, E.APROBADO],
    [E.ACEPTADA, E.VENCIDA],
    [E.APROBADO, E.EN_PRODUCCION],
    [E.EN_PRODUCCION, E.LISTO],
    [E.LISTO, E.ENTREGADO],
  ];

  it.each(validas)('%s → %s es válida', (desde, hacia) => {
    expect(puedeTransicionar(desde, hacia)).toBe(true);
    expect(() => validarTransicion(desde, hacia)).not.toThrow();
  });

  it('cualquier otra combinación lanza ConflictoEstadoError (409)', () => {
    let invalidas = 0;
    for (const desde of ESTADOS) {
      for (const hacia of ESTADOS) {
        if (validas.some(([a, b]) => a === desde && b === hacia)) continue;
        expect(() => validarTransicion(desde, hacia)).toThrow(ConflictoEstadoError);
        invalidas++;
      }
    }
    expect(invalidas).toBe(ESTADOS.length * ESTADOS.length - validas.length);
  });

  it.each([
    [E.BORRADOR, E.ENVIADA],
    [E.ENVIADA, E.APROBADO],
    [E.RECHAZADA, E.EN_PRODUCCION],
    [E.APROBADO, E.ENTREGADO],
    [E.ENTREGADO, E.BORRADOR],
  ])('ejemplo inválido: %s → %s', (desde, hacia) => {
    expect(() => validarTransicion(desde, hacia)).toThrow(/Transición inválida/);
  });

  it('los estados finales no tienen salida', () => {
    expect(transicionesDesde(E.RECHAZADA)).toEqual([]);
    expect(transicionesDesde(E.VENCIDA)).toEqual([]);
    expect(transicionesDesde(E.ENTREGADO)).toEqual([]);
  });

  it('id_estado corresponde al orden sembrado y es reversible', () => {
    expect(idEstado(E.BORRADOR)).toBe(1);
    expect(idEstado(E.ENTREGADO)).toBe(10);
    ESTADOS.forEach((e) => expect(estadoPorId(idEstado(e))).toBe(e));
    expect(() => estadoPorId(99)).toThrow();
  });

  it('reconoce nombres de estado válidos', () => {
    expect(esEstadoValido('En producción')).toBe(true);
    expect(esEstadoValido('Pagado')).toBe(false);
  });
});
