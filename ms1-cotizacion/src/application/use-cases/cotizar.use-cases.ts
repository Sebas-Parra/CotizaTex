import { calcularCotizacion, LineaSolicitada, ResultadoCotizacion } from '../../domain/calculadora-cotizacion';
import { Pedido } from '../../domain/pedido';
import { CatalogoRepositorio, PedidoRepositorio, Reloj, UsuarioActual } from '../ports';
import { cargarPedido, verificarDueno } from './comun';

/** RF-01: calcula la cotización en el servidor con el catálogo activo, sin guardar. */
export class CalcularCotizacion {
  constructor(private readonly catalogo: CatalogoRepositorio) {}

  async ejecutar(lineas: LineaSolicitada[]): Promise<ResultadoCotizacion> {
    const [prendas, zonas, escalas] = await Promise.all([
      this.catalogo.listarPrendas(true),
      this.catalogo.listarZonas(true),
      this.catalogo.listarEscalas(true),
    ]);
    return calcularCotizacion(lineas, { prendas, zonas, escalas });
  }
}

/** Crea el pedido en «Borrador» con precios recalculados (RN-05). */
export class CrearPedido {
  constructor(
    private readonly calcular: CalcularCotizacion,
    private readonly pedidos: PedidoRepositorio,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(usuario: UsuarioActual, lineas: LineaSolicitada[]): Promise<Pedido> {
    const cotizacion = await this.calcular.ejecutar(lineas);
    return this.pedidos.crear(Pedido.crear(usuario.id, cotizacion, this.reloj.ahora()));
  }
}

/** El cliente edita su pedido mientras está en «Borrador». */
export class ActualizarPedido {
  constructor(
    private readonly calcular: CalcularCotizacion,
    private readonly pedidos: PedidoRepositorio,
  ) {}

  async ejecutar(usuario: UsuarioActual, idPedido: string, lineas: LineaSolicitada[]): Promise<Pedido> {
    const pedido = await cargarPedido(this.pedidos, idPedido);
    verificarDueno(pedido, usuario);
    pedido.reemplazarDetalles(await this.calcular.ejecutar(lineas));
    return this.pedidos.guardar(pedido, { reemplazarDetalles: true });
  }
}
