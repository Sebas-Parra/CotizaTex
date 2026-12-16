import { Dinero } from '../../domain/dinero';
import { ReglaNegocioError } from '../../domain/errores';
import { EstadoPedido, NombreEstado } from '../../domain/estado-pedido';
import { MedioPago, Pedido, TipoPago } from '../../domain/pedido';
import { GeneradorPdf, Notificador, PedidoRepositorio, Reloj, UsuarioActual, VerificadorDisenos } from '../ports';
import { cargarPedido, verificarDueno, verificarLectura } from './comun';

/** Borrador → Por revisar (lo hace el cliente al terminar su pedido). */
export class SolicitarRevision {
  constructor(
    private readonly pedidos: PedidoRepositorio,
    private readonly disenos: VerificadorDisenos,
  ) {}

  async ejecutar(usuario: UsuarioActual, idPedido: string): Promise<Pedido> {
    const pedido = await cargarPedido(this.pedidos, idPedido);
    verificarDueno(pedido, usuario);
    pedido.solicitarRevision(); // valida la transición antes de consultar a MS3
    if (!(await this.disenos.tieneDisenos(idPedido, usuario.token ?? ''))) {
      throw new ReglaNegocioError(
        'Agrega al menos un diseño validado (subido o generado con IA) antes de solicitar la cotización',
      );
    }
    return this.pedidos.guardar(pedido);
  }
}

/** Por revisar → Enviada. Genera el PDF y lo envía por correo (RF-06, RF-10). */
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

/** El cliente acepta o rechaza su cotización (RF-05, RN-07). */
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

/** El administrador registra anticipo o saldo (RF-05, RN-08, RN-09). */
export class RegistrarPago {
  constructor(
    private readonly pedidos: PedidoRepositorio,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(idPedido: string, datos: DatosPago): Promise<Pedido> {
    const pedido = await cargarPedido(this.pedidos, idPedido);
    const pago = pedido.registrarPago(datos.tipo, datos.monto, datos.medio, this.reloj.ahora());
    return this.pedidos.guardar(pedido, { pagoNuevo: pago });
  }
}

/** El encargado avanza el pedido: En producción → Listo → Entregado (RF-05, RF-10). */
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

/** Descarga del PDF de la cotización por el dueño o el personal. */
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
