import { ValidacionError } from '../../domain/errores';
import { construirReporteVentas, ESTADOS_VENTA, ReporteVentas } from '../../domain/reporte-ventas';
import { PedidoRepositorio } from '../ports';

function validarFechaIso(valor: string): { anio: number; mes: number; dia: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!m) throw new ValidacionError('Fechas inválidas');
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  const check = new Date(Date.UTC(anio, mes - 1, dia));
  if (check.getUTCFullYear() !== anio || check.getUTCMonth() !== mes - 1 || check.getUTCDate() !== dia) {
    throw new ValidacionError('Fechas inválidas');
  }
  return { anio, mes, dia };
}

function siguienteDiaIso(valor: string): string {
  const { anio, mes, dia } = validarFechaIso(valor);
  const sig = new Date(Date.UTC(anio, mes - 1, dia + 1));
  return sig.toISOString().slice(0, 10);
}

function parsearFechaIso(valor: string, finDeDia = false): Date {
  validarFechaIso(valor);
  return new Date(`${valor}T${finDeDia ? '23:59:59.999' : '00:00:00.000'}-05:00`);
}

export class GenerarReporteVentas {
  constructor(private readonly pedidos: PedidoRepositorio) {}

  async ejecutar(desde: Date | string, hasta: Date | string): Promise<ReporteVentas> {
    if (desde instanceof Date || hasta instanceof Date) {
      const fDesde = desde instanceof Date ? desde : parsearFechaIso(desde);
      const fHasta = hasta instanceof Date ? hasta : parsearFechaIso(hasta, true);
      if (Number.isNaN(fDesde.getTime()) || Number.isNaN(fHasta.getTime())) {
        throw new ValidacionError('Fechas inválidas');
      }
      if (fHasta < fDesde) {
        throw new ValidacionError('La fecha final debe ser posterior a la inicial');
      }
      const pedidos = await this.pedidos.listar({ estados: [...ESTADOS_VENTA], desde: fDesde, hasta: fHasta });
      return construirReporteVentas(pedidos, fDesde, fHasta);
    }

    validarFechaIso(desde);
    validarFechaIso(hasta);
    const fechaDesde = new Date(`${desde}T00:00:00.000-05:00`);
    const fechaHastaInclusiva = new Date(`${hasta}T23:59:59.999-05:00`);
    const hastaExclusivo = new Date(`${siguienteDiaIso(hasta)}T00:00:00.000-05:00`);
    if (fechaHastaInclusiva < fechaDesde) {
      throw new ValidacionError('La fecha final debe ser posterior a la inicial');
    }
    const pedidos = await this.pedidos.listar({ estados: [...ESTADOS_VENTA], desde: fechaDesde, hastaExclusivo });
    return construirReporteVentas(pedidos, fechaDesde, fechaHastaInclusiva);
  }
}
