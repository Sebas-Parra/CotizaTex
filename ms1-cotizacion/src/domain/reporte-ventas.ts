import { CERO, Dinero, redondear } from './dinero';
import { EstadoPedido, NombreEstado } from './estado-pedido';
import { Pedido } from './pedido';

/** Un pedido cuenta como venta cuando fue aprobado (anticipo ≥ 50 %) o avanzó en producción. */
export const ESTADOS_VENTA: readonly NombreEstado[] = [
  EstadoPedido.APROBADO,
  EstadoPedido.EN_PRODUCCION,
  EstadoPedido.LISTO,
  EstadoPedido.ENTREGADO,
];

export interface FilaPrenda {
  nombrePrenda: string;
  cantidad: number;
  monto: Dinero;
}

export interface FilaPeriodo {
  periodo: string; // AAAA-MM-DD
  pedidos: number;
  total: Dinero;
}

export interface ReporteVentas {
  desde: Date;
  hasta: Date;
  cantidadPedidos: number;
  prendasVendidas: number;
  totalVendido: Dinero;
  totalCobrado: Dinero;
  saldoPorCobrar: Dinero;
  porPrenda: FilaPrenda[];
  porDia: FilaPeriodo[];
}

function claveDia(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

/** RF-07: agrega los pedidos vendidos del periodo (por fecha de creación). */
export function construirReporteVentas(pedidos: Pedido[], desde: Date, hasta: Date): ReporteVentas {
  const ventas = pedidos.filter((p) => ESTADOS_VENTA.includes(p.estado));
  const porPrenda = new Map<string, FilaPrenda>();
  const porDia = new Map<string, FilaPeriodo>();
  let totalVendido = CERO;
  let totalCobrado = CERO;
  let prendasVendidas = 0;

  for (const p of ventas) {
    totalVendido = totalVendido.plus(p.total);
    totalCobrado = totalCobrado.plus(p.anticipoPagado).plus(p.saldoPagado);
    prendasVendidas += p.cantidadTotal;
    for (const d of p.detalles) {
      const fila = porPrenda.get(d.nombrePrenda) ?? { nombrePrenda: d.nombrePrenda, cantidad: 0, monto: CERO };
      fila.cantidad += d.cantidad;
      fila.monto = fila.monto.plus(d.subtotalLinea);
      porPrenda.set(d.nombrePrenda, fila);
    }
    const clave = claveDia(p.fechaCreacion);
    const dia = porDia.get(clave) ?? { periodo: clave, pedidos: 0, total: CERO };
    dia.pedidos += 1;
    dia.total = dia.total.plus(p.total);
    porDia.set(clave, dia);
  }

  return {
    desde,
    hasta,
    cantidadPedidos: ventas.length,
    prendasVendidas,
    totalVendido: redondear(totalVendido),
    totalCobrado: redondear(totalCobrado),
    saldoPorCobrar: redondear(totalVendido.minus(totalCobrado)),
    porPrenda: [...porPrenda.values()].sort((a, b) => b.cantidad - a.cantidad),
    porDia: [...porDia.values()].sort((a, b) => a.periodo.localeCompare(b.periodo)),
  };
}
