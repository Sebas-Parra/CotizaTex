import { calcularAnticipoMinimo, LineaCalculada, ResultadoCotizacion } from './calculadora-cotizacion';
import { CERO, Dinero, dinero, redondear, tieneMaxDosDecimales } from './dinero';
import { ConflictoEstadoError, NoEncontradoError, ReglaNegocioError, ValidacionError } from './errores';
import { EstadoPedido, NombreEstado, validarTransicion } from './estado-pedido';

export const DIAS_VALIDEZ = 15;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

export type TipoPago = 'ANTICIPO' | 'SALDO';
export type MedioPago = 'TRANSFERENCIA' | 'EFECTIVO';
export type EstadoPago = 'PENDIENTE' | 'VERIFICADO' | 'RECHAZADO';
export const TIPOS_PAGO: readonly TipoPago[] = ['ANTICIPO', 'SALDO'];
export const MEDIOS_PAGO: readonly MedioPago[] = ['TRANSFERENCIA', 'EFECTIVO'];
export const ESTADOS_PAGO: readonly EstadoPago[] = ['PENDIENTE', 'VERIFICADO', 'RECHAZADO'];

export interface Pago {
  idPago?: string;
  tipo: TipoPago;
  monto: Dinero;
  medio: MedioPago;
  estado?: EstadoPago;
  referencia?: string | null;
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

export const ESTADOS_PRODUCCION: readonly NombreEstado[] = [
  EstadoPedido.EN_PRODUCCION,
  EstadoPedido.LISTO,
  EstadoPedido.ENTREGADO,
];

const ESTADOS_VENCIBLES: readonly NombreEstado[] = [EstadoPedido.ENVIADA, EstadoPedido.ACEPTADA];

/** Estados en los que un anticipo pendiente puede verificarse después de la aprobación. */
const ESTADOS_CON_ANTICIPO_TARDIO: NombreEstado[] = [
  EstadoPedido.APROBADO,
  EstadoPedido.EN_PRODUCCION,
  EstadoPedido.LISTO,
];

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

  get anticipoMinimo(): Dinero {
    return calcularAnticipoMinimo(this.props.total);
  }

  get saldoPendiente(): Dinero {
    return redondear(this.props.total.minus(this.props.anticipoPagado).minus(this.props.saldoPagado));
  }

  get anticipoPendienteVerificacion(): Dinero {
    return this.sumarPagos('ANTICIPO', 'PENDIENTE');
  }

  get saldoPendienteVerificacion(): Dinero {
    return this.sumarPagos('SALDO', 'PENDIENTE');
  }

  get montoEnVerificacion(): Dinero {
    return redondear(this.anticipoPendienteVerificacion.plus(this.saldoPendienteVerificacion));
  }

  private sumarPagos(tipo: TipoPago, estado: EstadoPago): Dinero {
    const suma = this.props.pagos
      .filter((p) => p.tipo === tipo && (p.estado ?? 'VERIFICADO') === estado)
      .reduce((acc, p) => acc.plus(p.monto), CERO);
    return redondear(suma);
  }

  esDe(idUsuario: string): boolean {
    return this.props.idCliente === idUsuario;
  }

  estaVencidaA(ahora: Date): boolean {
    return this.props.fechaVencimiento !== null && ahora.getTime() > this.props.fechaVencimiento.getTime();
  }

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

  rechazar(): void {
    this.transicionar(EstadoPedido.RECHAZADA);
  }

  registrarPago(
    tipo: TipoPago,
    montoEntrada: Dinero,
    medio: MedioPago,
    ahora: Date,
    opciones?: { estado?: EstadoPago; referencia?: string | null },
  ): Pago {
    const monto = dinero(montoEntrada);
    const estadoPago: EstadoPago = opciones?.estado ?? 'VERIFICADO';
    if (!TIPOS_PAGO.includes(tipo)) throw new ValidacionError('Tipo de pago inválido');
    if (!MEDIOS_PAGO.includes(medio)) throw new ValidacionError('Medio de pago inválido');
    if (!ESTADOS_PAGO.includes(estadoPago)) throw new ValidacionError('Estado de pago inválido');
    if (monto.lte(0) || !tieneMaxDosDecimales(monto)) {
      throw new ValidacionError('El monto debe ser mayor a 0 y tener máximo 2 decimales');
    }

    if (tipo === 'ANTICIPO') {
      this.validarAnticipo(monto, ahora, estadoPago);
      if (estadoPago === 'VERIFICADO') {
        this.props.anticipoPagado = redondear(this.props.anticipoPagado.plus(monto));
        if (this.props.anticipoPagado.gte(this.anticipoMinimo)) {
          this.transicionar(EstadoPedido.APROBADO);
        }
      }
    } else {
      this.validarSaldo(monto, estadoPago);
      if (estadoPago === 'VERIFICADO') {
        this.props.saldoPagado = redondear(this.props.saldoPagado.plus(monto));
      }
    }

    const pago: Pago = {
      tipo,
      monto,
      medio,
      estado: estadoPago,
      referencia: opciones?.referencia ?? null,
      fecha: ahora,
    };
    this.props.pagos.push(pago);
    return pago;
  }

  verificarPago(idPago: string, ahora: Date): Pago {
    const pago = this.props.pagos.find((p) => p.idPago === idPago);
    if (!pago) throw new NoEncontradoError('Pago no encontrado');
    if ((pago.estado ?? 'VERIFICADO') !== 'PENDIENTE') {
      throw new ConflictoEstadoError('Solo se pueden verificar pagos pendientes');
    }
    if (pago.tipo === 'ANTICIPO') {
      this.aplicarAnticipoVerificado(pago.monto, ahora);
    } else {
      this.validarSaldo(pago.monto, 'VERIFICADO');
      this.props.saldoPagado = redondear(this.props.saldoPagado.plus(pago.monto));
    }
    const actualizado: Pago = { ...pago, estado: 'VERIFICADO' };
    this.props.pagos = this.props.pagos.map((p) => (p.idPago === idPago ? actualizado : p));
    return actualizado;
  }

  private aplicarAnticipoVerificado(monto: Dinero, ahora: Date): void {
    if (this.props.estado === EstadoPedido.ACEPTADA) {
      this.aplicarAnticipoDeAprobacion(monto, ahora);
      return;
    }
    if (!ESTADOS_CON_ANTICIPO_TARDIO.includes(this.props.estado)) {
      throw new ConflictoEstadoError('El pedido no admite la verificación de este anticipo en su estado actual');
    }
    if (monto.gt(this.saldoPendiente)) {
      throw new ReglaNegocioError(`El pago supera el saldo pendiente ($${this.saldoPendiente.toFixed(2)})`);
    }
    this.props.anticipoPagado = redondear(this.props.anticipoPagado.plus(monto));
  }

  private aplicarAnticipoDeAprobacion(monto: Dinero, ahora: Date): void {
    if (this.estaVencidaA(ahora)) {
      throw new ReglaNegocioError(
        'La cotización venció: el anticipo debía verificarse antes de la fecha de vencimiento',
      );
    }
    if (this.props.anticipoPagado.plus(monto).gt(this.props.total)) {
      throw new ReglaNegocioError('El pago supera el total del pedido');
    }
    this.props.anticipoPagado = redondear(this.props.anticipoPagado.plus(monto));
    if (this.props.anticipoPagado.gte(this.anticipoMinimo)) {
      this.transicionar(EstadoPedido.APROBADO);
    }
  }

  rechazarPago(idPago: string): Pago {
    const pago = this.props.pagos.find((p) => p.idPago === idPago);
    if (!pago) throw new NoEncontradoError('Pago no encontrado');
    if ((pago.estado ?? 'VERIFICADO') !== 'PENDIENTE') {
      throw new ConflictoEstadoError('Solo se pueden rechazar pagos pendientes');
    }
    const actualizado: Pago = { ...pago, estado: 'RECHAZADO' };
    this.props.pagos = this.props.pagos.map((p) => (p.idPago === idPago ? actualizado : p));
    return actualizado;
  }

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

  vencerSiCorresponde(ahora: Date): boolean {
    if (!ESTADOS_VENCIBLES.includes(this.props.estado) || !this.estaVencidaA(ahora)) {
      return false;
    }
    this.transicionar(EstadoPedido.VENCIDA);
    return true;
  }

  private validarAnticipo(monto: Dinero, ahora: Date, estadoPago: EstadoPago): void {
    if (this.props.estado !== EstadoPedido.ACEPTADA) {
      throw new ConflictoEstadoError('El anticipo solo se registra sobre una cotización «Aceptada»');
    }
    if (this.estaVencidaA(ahora)) {
      throw new ReglaNegocioError(
        'La cotización venció: el anticipo debía registrarse antes de la fecha de vencimiento',
      );
    }
    const comprometido = this.props.anticipoPagado.plus(this.anticipoPendienteVerificacion);
    if (estadoPago === 'PENDIENTE') {
      const faltanteMinimo = redondear(this.anticipoMinimo.minus(comprometido));
      if (faltanteMinimo.lte(0)) {
        throw new ReglaNegocioError(
          `Ya tienes transferencias en verificación que cubren el anticipo mínimo ($${this.anticipoMinimo.toFixed(2)}). Espera a que el administrador las valide.`,
        );
      }
      if (monto.gt(faltanteMinimo)) {
        throw new ReglaNegocioError(
          `El monto supera lo que falta para completar el anticipo ($${faltanteMinimo.toFixed(2)}). Ingresa el monto exacto o menor.`,
        );
      }
    }
    if (comprometido.plus(monto).gt(this.props.total)) {
      throw new ReglaNegocioError('El pago supera el total del pedido');
    }
  }

  private validarSaldo(monto: Dinero, estadoPago: EstadoPago): void {
    const permitidos: NombreEstado[] = [EstadoPedido.APROBADO, EstadoPedido.EN_PRODUCCION, EstadoPedido.LISTO];
    if (!permitidos.includes(this.props.estado)) {
      throw new ConflictoEstadoError('El saldo solo se registra en pedidos aprobados, en producción o listos');
    }
    const enVerificacion = estadoPago === 'PENDIENTE' ? this.saldoPendienteVerificacion : CERO;
    const disponible = redondear(this.saldoPendiente.minus(enVerificacion));
    if (estadoPago === 'PENDIENTE' && disponible.lte(0)) {
      throw new ReglaNegocioError(
        'Ya tienes transferencias en verificación que cubren el saldo pendiente. Espera a que el administrador las valide.',
      );
    }
    if (monto.gt(disponible)) {
      throw new ReglaNegocioError(`El pago supera el saldo disponible por cubrir ($${disponible.toFixed(2)})`);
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
