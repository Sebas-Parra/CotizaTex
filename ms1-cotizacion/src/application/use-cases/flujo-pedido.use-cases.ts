import { randomBytes } from 'crypto';
import { CERO, Dinero, redondear } from '../../domain/dinero';
import { ConflictoEstadoError, ReglaNegocioError } from '../../domain/errores';
import { EstadoPedido, NombreEstado } from '../../domain/estado-pedido';
import { MedioPago, Pago, Pedido, TipoPago } from '../../domain/pedido';
import {
  ConfiguracionPago,
  ConfiguracionPagoRepositorio,
  GeneradorPdf,
  Notificador,
  PedidoRepositorio,
  Reloj,
  UsuarioActual,
  VerificadorDisenos,
} from '../ports';
import { cargarPedido, verificarDueno, verificarLectura } from './comun';

export class SolicitarRevision {
  constructor(
    private readonly pedidos: PedidoRepositorio,
    private readonly disenos: VerificadorDisenos,
  ) {}

  async ejecutar(usuario: UsuarioActual, idPedido: string): Promise<Pedido> {
    const pedido = await cargarPedido(this.pedidos, idPedido);
    verificarDueno(pedido, usuario);
    pedido.solicitarRevision();
    if (!(await this.disenos.tieneDisenos(idPedido, usuario.token ?? ''))) {
      throw new ReglaNegocioError(
        'Agrega al menos un diseño validado (subido o generado con IA) antes de solicitar la cotización',
      );
    }
    return this.pedidos.guardar(pedido);
  }
}

export class ConfirmarCotizacion {
  constructor(
    private readonly pedidos: PedidoRepositorio,
    private readonly disenos: VerificadorDisenos,
    private readonly pdf: GeneradorPdf,
    private readonly notificador: Notificador,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(usuario: UsuarioActual, idPedido: string): Promise<Pedido> {
    const pedido = await cargarPedido(this.pedidos, idPedido);
    verificarDueno(pedido, usuario);
    const ahora = this.reloj.ahora();
    pedido.solicitarRevision();
    if (!(await this.disenos.tieneDisenos(idPedido, usuario.token ?? ''))) {
      throw new ReglaNegocioError(
        'Agrega al menos un diseño validado (subido o generado con IA) antes de confirmar la cotización',
      );
    }
    pedido.enviar(ahora);
    pedido.aceptar(ahora);
    const guardado = await this.pedidos.guardar(pedido);
    const documento = await this.pdf.cotizacion(guardado);
    await this.notificador.cotizacionEnviada(guardado, documento);
    return guardado;
  }
}

export class EnviarCotizacion {
  constructor(
    private readonly pedidos: PedidoRepositorio,
    private readonly pdf: GeneradorPdf,
    private readonly notificador: Notificador,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(idPedido: string): Promise<Pedido> {
    const pedido = await cargarPedido(this.pedidos, idPedido);
    pedido.enviar(this.reloj.ahora());
    const guardado = await this.pedidos.guardar(pedido);
    const documento = await this.pdf.cotizacion(guardado);
    await this.notificador.cotizacionEnviada(guardado, documento);
    return guardado;
  }
}

export class ResponderCotizacion {
  constructor(
    private readonly pedidos: PedidoRepositorio,
    private readonly reloj: Reloj,
  ) {}

  async aceptar(usuario: UsuarioActual, idPedido: string): Promise<Pedido> {
    const pedido = await cargarPedido(this.pedidos, idPedido);
    verificarDueno(pedido, usuario);
    pedido.aceptar(this.reloj.ahora());
    return this.pedidos.guardar(pedido);
  }

  async rechazar(usuario: UsuarioActual, idPedido: string): Promise<Pedido> {
    const pedido = await cargarPedido(this.pedidos, idPedido);
    verificarDueno(pedido, usuario);
    pedido.rechazar();
    return this.pedidos.guardar(pedido);
  }
}

export interface DatosPago {
  tipo: TipoPago;
  monto: Dinero;
  medio: MedioPago;
}

export class RegistrarPago {
  constructor(
    private readonly pedidos: PedidoRepositorio,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(idPedido: string, datos: DatosPago): Promise<Pedido> {
    const pedido = await cargarPedido(this.pedidos, idPedido);
    if (datos.tipo === 'SALDO' && pedido.estado !== EstadoPedido.LISTO) {
      throw new ConflictoEstadoError('El cobro del saldo solo se habilita cuando el pedido está «Listo» para entrega');
    }
    const pago = pedido.registrarPago(datos.tipo, datos.monto, datos.medio, this.reloj.ahora(), {
      estado: 'VERIFICADO',
    });
    return this.pedidos.guardar(pedido, { pagoNuevo: pago });
  }
}

export class VerificarPago {
  constructor(
    private readonly pedidos: PedidoRepositorio,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(idPedido: string, idPago: string): Promise<Pedido> {
    const pedido = await cargarPedido(this.pedidos, idPedido);
    const pagoActualizado = pedido.verificarPago(idPago, this.reloj.ahora());
    return this.pedidos.guardar(pedido, { pagoActualizado });
  }
}

export class RechazarPago {
  constructor(private readonly pedidos: PedidoRepositorio) {}

  async ejecutar(idPedido: string, idPago: string): Promise<Pedido> {
    const pedido = await cargarPedido(this.pedidos, idPedido);
    const pagoActualizado = pedido.rechazarPago(idPago);
    return this.pedidos.guardar(pedido, { pagoActualizado });
  }
}

export class RegistrarTransferenciaQr {
  constructor(
    private readonly pedidos: PedidoRepositorio,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(idPedido: string, monto: Dinero, referencia?: string | null): Promise<{ pedido: Pedido; pago: Pago }> {
    const pedido = await cargarPedido(this.pedidos, idPedido);
    let tipo: TipoPago;
    if (pedido.estado === EstadoPedido.ACEPTADA) {
      tipo = 'ANTICIPO';
    } else if (pedido.estado === EstadoPedido.LISTO) {
      tipo = 'SALDO';
    } else if (pedido.estado === EstadoPedido.APROBADO || pedido.estado === EstadoPedido.EN_PRODUCCION) {
      throw new ConflictoEstadoError('El pago del saldo por QR se habilita cuando el pedido esté «Listo» para entrega');
    } else {
      throw new ConflictoEstadoError('Este pedido no admite pagos en su estado actual');
    }
    const refLimpia = referencia?.trim();
    const codigoRef =
      refLimpia && refLimpia.length > 0 ? refLimpia : `DEUNA-${randomBytes(3).toString('hex').toUpperCase()}`;
    const ahora = this.reloj.ahora();
    const pagoNuevo = pedido.registrarPago(tipo, monto, 'TRANSFERENCIA', ahora, {
      estado: 'PENDIENTE',
      referencia: codigoRef,
    });
    const guardado = await this.pedidos.guardar(pedido, { pagoNuevo });
    const persistido =
      [...guardado.pagos].reverse().find((p) => p.referencia === codigoRef && p.estado === 'PENDIENTE') ?? pagoNuevo;
    return { pedido: guardado, pago: persistido };
  }
}

export interface ResumenPagoQr {
  idPedido: string;
  estado: NombreEstado;
  fechaVencimiento: Date | null;
  total: number;
  anticipoMinimo: number;
  anticipoPagado: number;
  anticipoPendienteVerificacion: number;
  saldoPagado: number;
  saldoPendiente: number;
  saldoPendienteVerificacion: number;
  montoEnVerificacion: number;
  cuenta: ConfiguracionPago;
  tipoPagoPermitido: TipoPago | null;
  montoSugerido: number;
  montoMaximoPermitido: number;
  puedePagar: boolean;
  motivoBloqueo: string | null;
}

export class ConsultarPagoQr {
  constructor(
    private readonly pedidos: PedidoRepositorio,
    private readonly configRepo: ConfiguracionPagoRepositorio,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(idPedido: string): Promise<ResumenPagoQr> {
    const [pedido, cuenta] = await Promise.all([cargarPedido(this.pedidos, idPedido), this.configRepo.obtener()]);
    const ahora = this.reloj.ahora();
    const esAnticipo = pedido.estado === EstadoPedido.ACEPTADA;
    const esSaldo = pedido.estado === EstadoPedido.LISTO;
    const enTaller = pedido.estado === EstadoPedido.APROBADO || pedido.estado === EstadoPedido.EN_PRODUCCION;

    let tipoPagoPermitido: TipoPago | null = null;
    let montoSugerido = CERO;
    let montoMaximoPermitido = CERO;
    let puedePagar = false;
    let motivoBloqueo: string | null = null;

    if (esAnticipo) {
      tipoPagoPermitido = 'ANTICIPO';
      if (pedido.estaVencidaA(ahora)) {
        motivoBloqueo = 'La cotización venció y ya no admite anticipos.';
      } else {
        const comprometido = redondear(pedido.anticipoPagado.plus(pedido.anticipoPendienteVerificacion));
        const restanteTotal = redondear(pedido.total.minus(comprometido));
        const faltanteMinimo = redondear(pedido.anticipoMinimo.minus(comprometido));
        if (faltanteMinimo.lte(0)) {
          motivoBloqueo = `Ya tienes transferencias por $${comprometido.toFixed(2)} que cubren el anticipo mínimo ($${pedido.anticipoMinimo.toFixed(2)}). Espera a que el administrador las valide.`;
        } else if (restanteTotal.lte(0)) {
          motivoBloqueo = 'El monto total del pedido ya está cubierto.';
        } else {
          puedePagar = true;
          montoMaximoPermitido = faltanteMinimo;
          montoSugerido = faltanteMinimo;
        }
      }
    } else if (esSaldo) {
      tipoPagoPermitido = 'SALDO';
      const disponible = redondear(pedido.saldoPendiente.minus(pedido.saldoPendienteVerificacion));
      if (disponible.lte(0)) {
        motivoBloqueo = pedido.saldoPendienteVerificacion.gt(0)
          ? 'Ya tienes transferencias en verificación que cubren el saldo pendiente. Espera a que el administrador las valide.'
          : 'Este enlace de pago está deshabilitado porque el pedido ya fue pagado en su totalidad.';
      } else {
        puedePagar = true;
        montoMaximoPermitido = disponible;
        montoSugerido = disponible;
      }
    } else if (enTaller) {
      motivoBloqueo =
        'El anticipo ya fue aprobado. El pago del saldo por QR se habilitará cuando tu pedido esté listo para entrega.';
    } else if (pedido.estado === EstadoPedido.ENTREGADO) {
      motivoBloqueo = 'Este enlace de pago está deshabilitado porque el pedido ya fue pagado en su totalidad.';
    } else {
      motivoBloqueo = 'Este pedido no admite pagos en su estado actual.';
    }

    const num = (d: Dinero) => Number(d.toFixed(2));
    return {
      idPedido: pedido.idPedido as string,
      estado: pedido.estado,
      fechaVencimiento: pedido.fechaVencimiento,
      total: num(pedido.total),
      anticipoMinimo: num(pedido.anticipoMinimo),
      anticipoPagado: num(pedido.anticipoPagado),
      anticipoPendienteVerificacion: num(pedido.anticipoPendienteVerificacion),
      saldoPagado: num(pedido.saldoPagado),
      saldoPendiente: num(pedido.saldoPendiente),
      saldoPendienteVerificacion: num(pedido.saldoPendienteVerificacion),
      montoEnVerificacion: num(pedido.montoEnVerificacion),
      cuenta,
      tipoPagoPermitido,
      montoSugerido: num(montoSugerido),
      montoMaximoPermitido: num(montoMaximoPermitido),
      puedePagar,
      motivoBloqueo,
    };
  }
}

export class CambiarEstadoProduccion {
  constructor(
    private readonly pedidos: PedidoRepositorio,
    private readonly notificador: Notificador,
  ) {}

  async ejecutar(idPedido: string, destino: NombreEstado): Promise<Pedido> {
    const pedido = await cargarPedido(this.pedidos, idPedido);
    pedido.cambiarEstadoProduccion(destino);
    const guardado = await this.pedidos.guardar(pedido);
    if (destino === EstadoPedido.LISTO) {
      await this.notificador.pedidoListo(guardado);
    }
    return guardado;
  }
}

export class ObtenerPdfCotizacion {
  constructor(
    private readonly pedidos: PedidoRepositorio,
    private readonly pdf: GeneradorPdf,
  ) {}

  async ejecutar(usuario: UsuarioActual, idPedido: string): Promise<Buffer> {
    const pedido = await cargarPedido(this.pedidos, idPedido);
    verificarLectura(pedido, usuario);
    return this.pdf.cotizacion(pedido);
  }
}
