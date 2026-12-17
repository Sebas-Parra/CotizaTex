import {
  escalasSeSolapan,
  validarEscala,
  validarNombre,
  validarPrecioBase,
  validarRecargo,
} from '../../../src/domain/catalogo';
import { dinero, sumar, tieneMaxDosDecimales } from '../../../src/domain/dinero';
import { ValidacionError } from '../../../src/domain/errores';
import { EstadoPedido } from '../../../src/domain/estado-pedido';
import { Pedido } from '../../../src/domain/pedido';
import { construirReporteVentas } from '../../../src/domain/reporte-ventas';
import { FECHA_BASE, pedidoAprobado, pedidoEnviado, diasDespues } from '../../helpers/fabricas';

describe('Reglas del catálogo (RF-02)', () => {
  it('valida nombres', () => {
    expect(validarNombre('  Camiseta  ', 'Nombre')).toBe('Camiseta');
    expect(() => validarNombre('   ', 'Nombre')).toThrow(ValidacionError);
    expect(() => validarNombre(undefined, 'Nombre')).toThrow(ValidacionError);
    expect(() => validarNombre('x'.repeat(101), 'Nombre')).toThrow(ValidacionError);
  });

  it('precio base > 0 con 2 decimales', () => {
    expect(() => validarPrecioBase(dinero('6.50'))).not.toThrow();
    expect(() => validarPrecioBase(dinero('0'))).toThrow(ValidacionError);
    expect(() => validarPrecioBase(dinero('6.505'))).toThrow(ValidacionError);
  });

  it('recargo ≥ 0', () => {
    expect(() => validarRecargo(dinero('0'))).not.toThrow();
    expect(() => validarRecargo(dinero('-1'))).toThrow(ValidacionError);
  });

  it('valida escalas', () => {
    expect(() => validarEscala({ cantidadMinima: 1, cantidadMaxima: 19, porcentaje: dinero(0) })).not.toThrow();
    expect(() => validarEscala({ cantidadMinima: 0, cantidadMaxima: 19, porcentaje: dinero(0) })).toThrow();
    expect(() => validarEscala({ cantidadMinima: 20, cantidadMaxima: 19, porcentaje: dinero(0) })).toThrow();
    expect(() => validarEscala({ cantidadMinima: 1.5, cantidadMaxima: 19, porcentaje: dinero(0) })).toThrow();
    expect(() => validarEscala({ cantidadMinima: 1, cantidadMaxima: 19, porcentaje: dinero(101) })).toThrow();
  });

  it('detecta solapamiento de rangos', () => {
    expect(
      escalasSeSolapan({ cantidadMinima: 1, cantidadMaxima: 19 }, { cantidadMinima: 20, cantidadMaxima: 99 }),
    ).toBe(false);
    expect(
      escalasSeSolapan({ cantidadMinima: 1, cantidadMaxima: 20 }, { cantidadMinima: 20, cantidadMaxima: 99 }),
    ).toBe(true);
  });

  it('utilidades de dinero', () => {
    expect(sumar([dinero('0.1'), dinero('0.2')]).toString()).toBe('0.3');
    expect(tieneMaxDosDecimales(dinero('1.23'))).toBe(true);
    expect(tieneMaxDosDecimales(dinero('1.234'))).toBe(false);
  });
});

describe('Reporte de ventas (RF-07)', () => {
  it('agrega solo pedidos vendidos', () => {
    const vendido = pedidoAprobado();
    const r = construirReporteVentas([vendido, pedidoEnviado()], FECHA_BASE, diasDespues(FECHA_BASE, 30));
    expect(r.cantidadPedidos).toBe(1);
    expect(r.prendasVendidas).toBe(25);
    expect(r.totalVendido.toFixed(2)).toBe('218.50');
    expect(r.totalCobrado.toFixed(2)).toBe('109.25');
    expect(r.saldoPorCobrar.toFixed(2)).toBe('109.25');
    expect(r.porPrenda).toEqual([expect.objectContaining({ nombrePrenda: 'Camiseta cuello redondo', cantidad: 25 })]);
    expect(r.porPrenda[0].monto.toFixed(2)).toBe('200.00');
    expect(r.porDia).toEqual([expect.objectContaining({ periodo: '2026-12-01', pedidos: 1 })]);
  });

  it('agrupa varios pedidos del mismo día', () => {
    const r = construirReporteVentas([pedidoAprobado(), pedidoAprobado()], FECHA_BASE, FECHA_BASE);
    expect(r.porDia[0].pedidos).toBe(2);
    expect(r.porDia[0].total.toFixed(2)).toBe('437.00');
  });

  it('reporte vacío', () => {
    const r = construirReporteVentas([], FECHA_BASE, FECHA_BASE);
    expect(r.cantidadPedidos).toBe(0);
    expect(r.totalVendido.toFixed(2)).toBe('0.00');
  });

  it('agrupa por día según America/Guayaquil aunque en UTC sea el día siguiente', () => {
    const nocturno = Pedido.reconstruir({
      ...pedidoAprobado().toProps(),
      estado: EstadoPedido.APROBADO,
      fechaCreacion: new Date('2026-12-01T23:15:00.000-05:00'),
    });
    const r = construirReporteVentas([nocturno], FECHA_BASE, FECHA_BASE);
    expect(r.porDia).toEqual([expect.objectContaining({ periodo: '2026-12-01', pedidos: 1 })]);
  });
});
