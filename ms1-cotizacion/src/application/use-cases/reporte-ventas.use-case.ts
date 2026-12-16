import { ValidacionError } from '../../domain/errores';
import { construirReporteVentas, ESTADOS_VENTA, ReporteVentas } from '../../domain/reporte-ventas';
import { PedidoRepositorio } from '../ports';

function aFechaInicio(valor: Date | string): Date {
  return valor instanceof Date ? valor : new Date(`${valor}T00:00:00.000-05:00`);
}

function aFechaFin(valor: Date | string): Date {
  return valor instanceof Date ? valor : new Date(`${valor}T23:59:59.999-05:00`);
}

export class GenerarReporteVentas {
  constructor(private readonly pedidos: PedidoRepositorio) {}

  async ejecutar(desde: Date | string, hasta: Date | string): Promise<ReporteVentas> {
    const fechaDesde = aFechaInicio(desde);
    const fechaHasta = aFechaFin(hasta);
    if (Number.isNaN(fechaDesde.getTime()) || Number.isNaN(fechaHasta.getTime())) {
      throw new ValidacionError('Fechas inválidas');
    }
    if (fechaHasta < fechaDesde) {
      throw new ValidacionError('La fecha final debe ser posterior a la inicial');
    }
    const pedidos = await this.pedidos.listar({ estados: [...ESTADOS_VENTA], desde: fechaDesde, hasta: fechaHasta });
    return construirReporteVentas(pedidos, fechaDesde, fechaHasta);
  }
}
