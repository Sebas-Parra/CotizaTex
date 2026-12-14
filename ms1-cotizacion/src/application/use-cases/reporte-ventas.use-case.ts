import { ValidacionError } from '../../domain/errores';
import { construirReporteVentas, ESTADOS_VENTA, ReporteVentas } from '../../domain/reporte-ventas';
import { PedidoRepositorio } from '../ports';

/** RF-07: reporte de ventas por periodo [desde, hasta] (fechas inclusivas). */
export class GenerarReporteVentas {
  constructor(private readonly pedidos: PedidoRepositorio) {}

  async ejecutar(desde: Date, hasta: Date): Promise<ReporteVentas> {
    if (Number.isNaN(desde.getTime()) || Number.isNaN(hasta.getTime())) {
      throw new ValidacionError('Fechas inválidas');
    }
    if (hasta < desde) {
      throw new ValidacionError('La fecha final debe ser posterior a la inicial');
    }
    const pedidos = await this.pedidos.listar({ estados: [...ESTADOS_VENTA], desde, hasta });
    return construirReporteVentas(pedidos, desde, hasta);
  }
}
