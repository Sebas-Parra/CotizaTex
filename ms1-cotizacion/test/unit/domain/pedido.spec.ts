import { calcularCotizacion } from '../../../src/domain/calculadora-cotizacion';
import { dinero } from '../../../src/domain/dinero';
import { ConflictoEstadoError, ReglaNegocioError, ValidacionError } from '../../../src/domain/errores';
import { EstadoPedido as E } from '../../../src/domain/estado-pedido';
import { DIAS_VALIDEZ, MedioPago, Pedido, TipoPago } from '../../../src/domain/pedido';
import {
  catalogoSemilla,
  CLIENTE_ID,
  diasDespues,
  FECHA_BASE,
  OTRO_CLIENTE_ID,
  pedidoAceptado,
  pedidoAprobado,
  pedidoCasoObligatorio,
  pedidoEnviado,
} from '../../helpers/fabricas';

describe('Agregado Pedido', () => {
  it('se crea en «Borrador» con los totales calculados', () => {
    const p = pedidoCasoObligatorio();
    expect(p.estado).toBe(E.BORRADOR);
    expect(p.total.toFixed(2)).toBe('218.50');
    expect(p.anticipoPagado.toFixed(2)).toBe('0.00');
    expect(p.saldoPendiente.toFixed(2)).toBe('218.50');
    expect(p.anticipoMinimo.toFixed(2)).toBe('109.25');
    expect(p.cantidadTotal).toBe(25);
    expect(p.esDe(CLIENTE_ID)).toBe(true);
    expect(p.esDe(OTRO_CLIENTE_ID)).toBe(false);
  });

  it('solo se editan los detalles en «Borrador»', () => {
    const p = pedidoCasoObligatorio();
    const nueva = calcularCotizacion(
      [{ idPrenda: 3, color: 'Negro', talla: 'S', cantidad: 2, zonas: [1] }],
      catalogoSemilla(),
    );
    p.reemplazarDetalles(nueva);
    expect(p.total.toFixed(2)).toBe('21.16');
    p.solicitarRevision();
    expect(() => p.reemplazarDetalles(nueva)).toThrow(ConflictoEstadoError);
  });

  describe('RN-06 validez de 15 días desde fecha_envio', () => {
    it('al enviar fija fecha_envio y fecha_vencimiento = +15 días', () => {
      const p = pedidoEnviado();
      expect(p.estado).toBe(E.ENVIADA);
      expect(p.fechaEnvio).toEqual(FECHA_BASE);
      expect(p.fechaVencimiento).toEqual(diasDespues(FECHA_BASE, DIAS_VALIDEZ));
    });

    it('no está vencida el día 15 y sí después', () => {
      const p = pedidoEnviado();
      expect(p.estaVencidaA(diasDespues(FECHA_BASE, 15))).toBe(false);
      expect(p.estaVencidaA(diasDespues(FECHA_BASE, 15.01))).toBe(true);
    });

    it('no se puede enviar un borrador sin pasar por revisión', () => {
      expect(() => pedidoCasoObligatorio().enviar(FECHA_BASE)).toThrow(ConflictoEstadoError);
    });

    it('no se acepta una cotización vencida', () => {
      const p = pedidoEnviado();
      expect(() => p.aceptar(diasDespues(FECHA_BASE, 16))).toThrow(/venció/);
      expect(p.estado).toBe(E.ENVIADA);
    });
  });

  describe('RN-07 rechazo', () => {
    it('el rechazo deja «Rechazada» y no puede pasar a producción', () => {
      const p = pedidoEnviado();
      p.rechazar();
      expect(p.estado).toBe(E.RECHAZADA);
      expect(() => p.cambiarEstadoProduccion(E.EN_PRODUCCION)).toThrow(ConflictoEstadoError);
      expect(() => p.registrarPago('ANTICIPO', dinero(200), 'EFECTIVO', FECHA_BASE)).toThrow(ConflictoEstadoError);
    });

    it('no se rechaza una cotización ya aceptada', () => {
      expect(() => pedidoAceptado().rechazar()).toThrow(ConflictoEstadoError);
    });
  });

  describe('RN-08 aprobación con anticipo ≥ 50 % antes del vencimiento', () => {
    it('anticipo exacto del 50 % ($109,25) aprueba el pedido', () => {
      const p = pedidoAprobado();
      expect(p.estado).toBe(E.APROBADO);
      expect(p.anticipoPagado.toFixed(2)).toBe('109.25');
      expect(p.pagos).toHaveLength(1);
    });

    it('ANTICIPO MENOR AL 50 %: se registra pero el pedido sigue «Aceptada»', () => {
      const p = pedidoAceptado();
      p.registrarPago('ANTICIPO', dinero('109.24'), 'TRANSFERENCIA', diasDespues(FECHA_BASE, 2));
      expect(p.estado).toBe(E.ACEPTADA);
      expect(p.anticipoPagado.toFixed(2)).toBe('109.24');
    });

    it('anticipos parciales se acumulan hasta aprobar', () => {
      const p = pedidoAceptado();
      p.registrarPago('ANTICIPO', dinero('50'), 'EFECTIVO', diasDespues(FECHA_BASE, 2));
      expect(p.estado).toBe(E.ACEPTADA);
      p.registrarPago('ANTICIPO', dinero('59.25'), 'TRANSFERENCIA', diasDespues(FECHA_BASE, 3));
      expect(p.estado).toBe(E.APROBADO);
    });

    it('rechaza anticipo registrado después de fecha_vencimiento', () => {
      const p = pedidoAceptado();
      expect(() => p.registrarPago('ANTICIPO', dinero('150'), 'EFECTIVO', diasDespues(FECHA_BASE, 16))).toThrow(
        ReglaNegocioError,
      );
    });

    it('el anticipo solo aplica sobre una cotización aceptada', () => {
      expect(() => pedidoEnviado().registrarPago('ANTICIPO', dinero(150), 'EFECTIVO', FECHA_BASE)).toThrow(
        ConflictoEstadoError,
      );
    });

    it('el anticipo no puede superar el total', () => {
      expect(() =>
        pedidoAceptado().registrarPago('ANTICIPO', dinero('218.51'), 'EFECTIVO', diasDespues(FECHA_BASE, 1)),
      ).toThrow(ReglaNegocioError);
    });

    it.each([
      ['0', 'EFECTIVO'],
      ['-5', 'EFECTIVO'],
      ['10.555', 'EFECTIVO'],
    ])('monto inválido %s → ValidacionError', (monto, medio) => {
      expect(() =>
        pedidoAceptado().registrarPago('ANTICIPO', dinero(monto), medio as MedioPago, diasDespues(FECHA_BASE, 1)),
      ).toThrow(ValidacionError);
    });

    it('tipo y medio de pago deben ser válidos', () => {
      const p = pedidoAceptado();
      expect(() => p.registrarPago('CUOTA' as TipoPago, dinero(1), 'EFECTIVO', FECHA_BASE)).toThrow(ValidacionError);
      expect(() => p.registrarPago('ANTICIPO', dinero(1), 'CHEQUE' as MedioPago, FECHA_BASE)).toThrow(ValidacionError);
    });
  });

  describe('RN-09 saldo y entrega', () => {
    it('saldo = total − anticipo − saldo pagado; solo se entrega con saldo 0', () => {
      const p = pedidoAprobado();
      expect(p.saldoPendiente.toFixed(2)).toBe('109.25');
      p.cambiarEstadoProduccion(E.EN_PRODUCCION);
      p.cambiarEstadoProduccion(E.LISTO);
      expect(() => p.cambiarEstadoProduccion(E.ENTREGADO)).toThrow(ReglaNegocioError);

      p.registrarPago('SALDO', dinero('100'), 'EFECTIVO', diasDespues(FECHA_BASE, 5));
      expect(p.saldoPendiente.toFixed(2)).toBe('9.25');
      expect(() => p.cambiarEstadoProduccion(E.ENTREGADO)).toThrow(/saldo pendiente/);

      p.registrarPago('SALDO', dinero('9.25'), 'TRANSFERENCIA', diasDespues(FECHA_BASE, 6));
      expect(p.saldoPendiente.toFixed(2)).toBe('0.00');
      p.cambiarEstadoProduccion(E.ENTREGADO);
      expect(p.estado).toBe(E.ENTREGADO);
      expect(p.saldoPagado.toFixed(2)).toBe('109.25');
    });

    it('el saldo no puede superar lo pendiente', () => {
      expect(() => pedidoAprobado().registrarPago('SALDO', dinero('109.26'), 'EFECTIVO', FECHA_BASE)).toThrow(
        ReglaNegocioError,
      );
    });

    it('no se registra saldo antes de la aprobación', () => {
      expect(() => pedidoAceptado().registrarPago('SALDO', dinero('10'), 'EFECTIVO', FECHA_BASE)).toThrow(
        ConflictoEstadoError,
      );
    });
  });

  describe('RN-10 producción', () => {
    it('no se salta estados de producción', () => {
      const p = pedidoAprobado();
      expect(() => p.cambiarEstadoProduccion(E.LISTO)).toThrow(ConflictoEstadoError);
    });

    it('solo acepta estados de producción como destino', () => {
      expect(() => pedidoAprobado().cambiarEstadoProduccion(E.ACEPTADA)).toThrow(ValidacionError);
    });
  });

  describe('RF-14 vencimiento automático', () => {
    it('VENCIMIENTO: una cotización enviada sin anticipo vence pasados 15 días', () => {
      const p = pedidoEnviado();
      expect(p.vencerSiCorresponde(diasDespues(FECHA_BASE, 10))).toBe(false);
      expect(p.vencerSiCorresponde(diasDespues(FECHA_BASE, 16))).toBe(true);
      expect(p.estado).toBe(E.VENCIDA);
    });

    it('una cotización aceptada con anticipo insuficiente también vence', () => {
      const p = pedidoAceptado();
      p.registrarPago('ANTICIPO', dinero('20'), 'EFECTIVO', diasDespues(FECHA_BASE, 2));
      expect(p.vencerSiCorresponde(diasDespues(FECHA_BASE, 16))).toBe(true);
      expect(p.estado).toBe(E.VENCIDA);
    });

    it('un pedido aprobado o en borrador no vence', () => {
      expect(pedidoAprobado().vencerSiCorresponde(diasDespues(FECHA_BASE, 60))).toBe(false);
      expect(pedidoCasoObligatorio().vencerSiCorresponde(diasDespues(FECHA_BASE, 60))).toBe(false);
    });
  });

  it('reconstruir y toProps conservan el estado', () => {
    const p = pedidoAprobado();
    const copia = Pedido.reconstruir({ ...p.toProps(), idPedido: 'abc' });
    expect(copia.idPedido).toBe('abc');
    expect(copia.estado).toBe(E.APROBADO);
    expect(copia.subtotal.toFixed(2)).toBe('200.00');
    expect(copia.descuentoAplicado.toFixed(2)).toBe('10.00');
    expect(copia.iva.toFixed(2)).toBe('28.50');
    expect(copia.fechaCreacion).toEqual(FECHA_BASE);
    expect(copia.detalles).toHaveLength(2);
  });

  describe('Transferencias QR pendientes y verificación', () => {
    it('una transferencia PENDIENTE no aprueba hasta ser verificada y bloquea nuevas si cubre el anticipo mínimo', () => {
      const p = pedidoAceptado();
      const pago = p.registrarPago('ANTICIPO', dinero('109.25'), 'TRANSFERENCIA', diasDespues(FECHA_BASE, 1), {
        estado: 'PENDIENTE',
        referencia: 'DEUNA-001',
      });
      pago.idPago = 'pago-1';
      expect(p.estado).toBe(E.ACEPTADA);
      expect(p.anticipoPagado.toFixed(2)).toBe('0.00');
      expect(p.anticipoPendienteVerificacion.toFixed(2)).toBe('109.25');
      expect(() =>
        p.registrarPago('ANTICIPO', dinero('10'), 'TRANSFERENCIA', diasDespues(FECHA_BASE, 1), {
          estado: 'PENDIENTE',
          referencia: 'DEUNA-002',
        }),
      ).toThrow(ReglaNegocioError);

      p.verificarPago('pago-1', diasDespues(FECHA_BASE, 2));
      expect(p.estado).toBe(E.APROBADO);
      expect(p.anticipoPagado.toFixed(2)).toBe('109.25');
      expect(p.anticipoPendienteVerificacion.toFixed(2)).toBe('0.00');
    });

    it('rechazar una transferencia pendiente libera el monto para volver a transferir', () => {
      const p = pedidoAceptado();
      const pago = p.registrarPago('ANTICIPO', dinero('109.25'), 'TRANSFERENCIA', diasDespues(FECHA_BASE, 1), {
        estado: 'PENDIENTE',
        referencia: 'DEUNA-ERR',
      });
      pago.idPago = 'pago-2';
      p.rechazarPago('pago-2');
      expect(p.estado).toBe(E.ACEPTADA);
      expect(p.anticipoPendienteVerificacion.toFixed(2)).toBe('0.00');
      expect(() =>
        p.registrarPago('ANTICIPO', dinero('109.25'), 'TRANSFERENCIA', diasDespues(FECHA_BASE, 1), {
          estado: 'PENDIENTE',
          referencia: 'DEUNA-OK',
        }),
      ).not.toThrow();
    });

    it('impide registrar saldo pendiente si las transferencias pendientes ya cubren lo debido', () => {
      const p = pedidoAprobado();
      p.registrarPago('SALDO', dinero('109.25'), 'TRANSFERENCIA', diasDespues(FECHA_BASE, 2), {
        estado: 'PENDIENTE',
        referencia: 'DEUNA-SALDO',
      });
      expect(() =>
        p.registrarPago('SALDO', dinero('1'), 'TRANSFERENCIA', diasDespues(FECHA_BASE, 2), {
          estado: 'PENDIENTE',
        }),
      ).toThrow(ReglaNegocioError);
    });

    it('impide transferir más del faltante exacto para completar el anticipo mínimo', () => {
      const p = pedidoAceptado();
      p.registrarPago('ANTICIPO', dinero('15.00'), 'EFECTIVO', diasDespues(FECHA_BASE, 1));
      expect(() =>
        p.registrarPago('ANTICIPO', dinero('94.26'), 'TRANSFERENCIA', diasDespues(FECHA_BASE, 1), {
          estado: 'PENDIENTE',
          referencia: 'DEUNA-EXCESO',
        }),
      ).toThrow(ReglaNegocioError);
      expect(() =>
        p.registrarPago('ANTICIPO', dinero('94.25'), 'TRANSFERENCIA', diasDespues(FECHA_BASE, 1), {
          estado: 'PENDIENTE',
          referencia: 'DEUNA-EXACTO',
        }),
      ).not.toThrow();
    });
  });
});
