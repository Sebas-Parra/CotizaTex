import { calcularAnticipoMinimo, LineaCalculada, ResultadoCotizacion } from './calculadora-cotizacion';
import { CERO, Dinero, dinero, redondear, tieneMaxDosDecimales } from './dinero';
import { ConflictoEstadoError, ReglaNegocioError, ValidacionError } from './errores';
import { EstadoPedido, NombreEstado, validarTransicion } from './estado-pedido';

/** RN-06: la cotización es válida 15 días desde fecha_envio. */
export const DIAS_VALIDEZ = 15;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

export type TipoPago = 'ANTICIPO' | 'SALDO';
export type MedioPago = 'TRANSFERENCIA' | 'EFECTIVO';
export const TIPOS_PAGO: readonly TipoPago[] = ['ANTICIPO', 'SALDO'];
export const MEDIOS_PAGO: readonly MedioPago[] = ['TRANSFERENCIA', 'EFECTIVO'];

export interface Pago {
  idPago?: string;
  tipo: TipoPago;
  monto: Dinero;
  medio: MedioPago;
  fecha: Date;
}

export interface DetallePedido extends LineaCalculada {
  idDetalle?: string;
}

export interface PedidoProps {
  idPedido?: string;
  idCliente: string;
  estado: NombreEstado;
  fechaCreacion: Date;
  subtotal: Dinero;
  descuentoAplicado: Dinero;
  iva: Dinero;
  total: Dinero;
  anticipoPagado: Dinero;
  saldoPagado: Dinero;
  fechaEnvio: Date | null;
  fechaVencimiento: Date | null;
  detalles: DetallePedido[];
  pagos: Pago[];
}

/** Estados de producción que puede fijar el encargado (RF-05). */
export const ESTADOS_PRODUCCION: readonly NombreEstado[] = [
  EstadoPedido.EN_PRODUCCION,
  EstadoPedido.LISTO,
  EstadoPedido.ENTREGADO,
];

/** Estados en los que una cotización puede vencer por falta de anticipo (RF-14). */
const ESTADOS_VENCIBLES: readonly NombreEstado[] = [EstadoPedido.ENVIADA, EstadoPedido.ACEPTADA];

/** Agregado raíz del pedido/cotización. Contiene todas las reglas RN-05 a RN-10. */
export class Pedido {
  private constructor(private props: PedidoProps) {}

  static crear(idCliente: string, cotizacion: ResultadoCotizacion, ahora: Date): Pedido {
    return new Pedido({
      idCliente,
      estado: EstadoPedido.BORRADOR,
      fechaCreacion: ahora,
      subtotal: cotizacion.subtotal,
      descuentoAplicado: cotizacion.descuento,
      iva: cotizacion.iva,
      total: cotizacion.total,
      anticipoPagado: CERO,
      saldoPagado: CERO,
      fechaEnvio: null,
      fechaVencimiento: null,
      detalles: cotizacion.lineas.map((l) => ({ ...l })),
      pagos: [],
    });
  }

  static reconstruir(props: PedidoProps): Pedido {
    return new Pedido({ ...props, detalles: [...props.detalles], pagos: [...props.pagos] });
  }

  // ---------- lectura ----------
  get idPedido(): string | undefined {
    return this.props.idPedido;
  }
  get idCliente(): string {
    return this.props.idCliente;
  }
  get estado(): NombreEstado {
    return this.props.estado;
  }
  get fechaCreacion(): Date {
    return this.props.fechaCreacion;
  }
  get subtotal(): Dinero {
    return this.props.subtotal;
  }
  get descuentoAplicado(): Dinero {
    return this.props.descuentoAplicado;
  }
  get iva(): Dinero {
    return this.props.iva;
  }
  get total(): Dinero {
    return this.props.total;
  }
  get anticipoPagado(): Dinero {
    return this.props.anticipoPagado;
  }
  get saldoPagado(): Dinero {
    return this.props.saldoPagado;
  }
  get fechaEnvio(): Date | null {
    return this.props.fechaEnvio;
  }
  get fechaVencimiento(): Date | null {
    return this.props.fechaVencimiento;
  }
  get detalles(): readonly DetallePedido[] {
    return this.props.detalles;
  }
  get pagos(): readonly Pago[] {
    return this.props.pagos;
  }
  get cantidadTotal(): number {
    return this.props.detalles.reduce((acc, d) => acc + d.cantidad, 0);
  }

  /** RN-08: anticipo mínimo = 50 % del total. */
  get anticipoMinimo(): Dinero {
    return calcularAnticipoMinimo(this.props.total);
  }

  /** RN-09: saldo = total − anticipo_pagado − saldo_pagado. */
  get saldoPendiente(): Dinero {
    return redondear(this.props.total.minus(this.props.anticipoPagado).minus(this.props.saldoPagado));
  }

  esDe(idUsuario: string): boolean {
    return this.props.idCliente === idUsuario;
  }

  /** RN-06: vencida si ya pasó fecha_vencimiento. */
  estaVencidaA(ahora: Date): boolean {
    return this.props.fechaVencimiento !== null && ahora.getTime() > this.props.fechaVencimiento.getTime();
  }

  // ---------- comportamiento ----------

  /** El cliente solo puede modificar el pedido mientras está en Borrador. */
  reemplazarDetalles(cotizacion: ResultadoCotizacion): void {
    if (this.props.estado !== EstadoPedido.BORRADOR) {
      throw new ConflictoEstadoError('Solo se puede modificar un pedido en estado «Borrador»');
    }
    this.props.detalles = cotizacion.lineas.map((l) => ({ ...l }));
    this.props.subtotal = cotizacion.subtotal;
    this.props.descuentoAplicado = cotizacion.descuento;
    this.props.iva = cotizacion.iva;
    this.props.total = cotizacion.total;
  }

  solicitarRevision(): void {
    this.transicionar(EstadoPedido.POR_REVISAR);
  }

  /** RN-06: al enviar se fija fecha_envio y fecha_vencimiento = fecha_envio + 15 días. */
  enviar(ahora: Date): void {
    this.transicionar(EstadoPedido.ENVIADA);
    this.props.fechaEnvio = ahora;
    this.props.fechaVencimiento = new Date(ahora.getTime() + DIAS_VALIDEZ * MS_POR_DIA);
  }

  aceptar(ahora: Date): void {
    validarTransicion(this.props.estado, EstadoPedido.ACEPTADA);
    if (this.estaVencidaA(ahora)) {
      throw new ConflictoEstadoError('La cotización ya venció y no puede aceptarse');
    }
    this.props.estado = EstadoPedido.ACEPTADA;
  }

  /** RN-07: el rechazo deja el pedido en «Rechazada» y nunca pasa a producción. */
  rechazar(): void {
    this.transicionar(EstadoPedido.RECHAZADA);
  }

  /**
   * RN-08 y RN-09. Registra un pago y, si el anticipo acumulado alcanza el 50 %
   * antes de fecha_vencimiento, aprueba el pedido.
   */
  registrarPago(tipo: TipoPago, montoEntrada: Dinero, medio: MedioPago, ahora: Date): Pago {
    const monto = dinero(montoEntrada);
    if (!TIPOS_PAGO.includes(tipo)) throw new ValidacionError('Tipo de pago inválido');
    if (!MEDIOS_PAGO.includes(medio)) throw new ValidacionError('Medio de pago inválido');
    if (monto.lte(0) || !tieneMaxDosDecimales(monto)) {
      throw new ValidacionError('El monto debe ser mayor a 0 y tener máximo 2 decimales');
    }

    if (tipo === 'ANTICIPO') {
      this.validarAnticipo(monto, ahora);
      this.props.anticipoPagado = redondear(this.props.anticipoPagado.plus(monto));
      if (this.props.anticipoPagado.gte(this.anticipoMinimo)) {
        this.transicionar(EstadoPedido.APROBADO);
      }
    } else {
      this.validarSaldo(monto);
      this.props.saldoPagado = redondear(this.props.saldoPagado.plus(monto));
    }

    const pago: Pago = { tipo, monto, medio, fecha: ahora };
    this.props.pagos.push(pago);
    return pago;
  }

  /** RF-05: avance en producción. RN-09: solo se entrega con saldo 0. */
  cambiarEstadoProduccion(destino: NombreEstado): void {
    if (!ESTADOS_PRODUCCION.includes(destino)) {
      throw new ValidacionError(`Estado de producción inválido: ${destino}`);
    }
    validarTransicion(this.props.estado, destino);
    if (destino === EstadoPedido.ENTREGADO && this.saldoPendiente.gt(0)) {
      throw new ReglaNegocioError(`No se puede entregar: saldo pendiente de $${this.saldoPendiente.toFixed(2)}`);
    }
    this.props.estado = destino;
  }

  /** RF-14: marca «Vencida» la cotización sin anticipo suficiente pasada su vigencia. */
  vencerSiCorresponde(ahora: Date): boolean {
    if (!ESTADOS_VENCIBLES.includes(this.props.estado) || !this.estaVencidaA(ahora)) {
      return false;
    }
    this.transicionar(EstadoPedido.VENCIDA);
    return true;
  }

  // ---------- privados ----------

  private validarAnticipo(monto: Dinero, ahora: Date): void {
    if (this.props.estado !== EstadoPedido.ACEPTADA) {
      throw new ConflictoEstadoError('El anticipo solo se registra sobre una cotización «Aceptada»');
    }
    if (this.estaVencidaA(ahora)) {
      throw new ReglaNegocioError(
        'La cotización venció: el anticipo debía registrarse antes de la fecha de vencimiento',
      );
    }
    if (this.props.anticipoPagado.plus(monto).gt(this.props.total)) {
      throw new ReglaNegocioError('El anticipo no puede superar el total del pedido');
    }
  }

  private validarSaldo(monto: Dinero): void {
    const permitidos: NombreEstado[] = [EstadoPedido.APROBADO, EstadoPedido.EN_PRODUCCION, EstadoPedido.LISTO];
    if (!permitidos.includes(this.props.estado)) {
      throw new ConflictoEstadoError('El saldo solo se registra en pedidos aprobados, en producción o listos');
    }
    if (monto.gt(this.saldoPendiente)) {
      throw new ReglaNegocioError(`El pago supera el saldo pendiente ($${this.saldoPendiente.toFixed(2)})`);
    }
  }

  private transicionar(destino: NombreEstado): void {
    validarTransicion(this.props.estado, destino);
    this.props.estado = destino;
  }

  toProps(): PedidoProps {
    return { ...this.props, detalles: [...this.props.detalles], pagos: [...this.props.pagos] };
  }
}
