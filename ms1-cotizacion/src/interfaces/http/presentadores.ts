import { EscalaDescuento, Prenda, ZonaImpresion } from '../../domain/catalogo';
import { ResultadoCotizacion } from '../../domain/calculadora-cotizacion';
import { Dinero } from '../../domain/dinero';
import { transicionesDesde } from '../../domain/estado-pedido';
import { Pedido } from '../../domain/pedido';
import { ReporteVentas } from '../../domain/reporte-ventas';

const n = (d: Dinero) => Number(d.toFixed(2));

export function cotizacionJson(r: ResultadoCotizacion) {
  return {
    lineas: r.lineas.map((l) => ({
      idPrenda: l.idPrenda,
      nombrePrenda: l.nombrePrenda,
      color: l.color,
      talla: l.talla,
      cantidad: l.cantidad,
      zonas: l.zonas.map((z) => ({ idZona: z.idZona, nombreZona: z.nombreZona, recargoPrecio: n(z.recargoPrecio) })),
      precioUnitario: n(l.precioUnitario),
      subtotalLinea: n(l.subtotalLinea),
    })),
    cantidadTotal: r.cantidadTotal,
    subtotal: n(r.subtotal),
    porcentajeDescuento: n(r.porcentajeDescuento),
    descuento: n(r.descuento),
    baseImponible: n(r.baseImponible),
    iva: n(r.iva),
    total: n(r.total),
    anticipoMinimo: n(r.anticipoMinimo),
  };
}

export function pedidoJson(p: Pedido) {
  return {
    idPedido: p.idPedido,
    idCliente: p.idCliente,
    estado: p.estado,
    transicionesPermitidas: transicionesDesde(p.estado),
    fechaCreacion: p.fechaCreacion,
    fechaEnvio: p.fechaEnvio,
    fechaVencimiento: p.fechaVencimiento,
    cantidadTotal: p.cantidadTotal,
    subtotal: n(p.subtotal),
    descuentoAplicado: n(p.descuentoAplicado),
    iva: n(p.iva),
    total: n(p.total),
    anticipoMinimo: n(p.anticipoMinimo),
    anticipoPagado: n(p.anticipoPagado),
    anticipoPendienteVerificacion: n(p.anticipoPendienteVerificacion),
    saldoPagado: n(p.saldoPagado),
    saldoPendiente: n(p.saldoPendiente),
    saldoPendienteVerificacion: n(p.saldoPendienteVerificacion),
    montoEnVerificacion: n(p.montoEnVerificacion),
    detalles: p.detalles.map((d) => ({
      idDetalle: d.idDetalle,
      idPrenda: d.idPrenda,
      nombrePrenda: d.nombrePrenda,
      color: d.color,
      talla: d.talla,
      cantidad: d.cantidad,
      precioUnitario: n(d.precioUnitario),
      subtotalLinea: n(d.subtotalLinea),
      zonas: d.zonas.map((z) => ({ idZona: z.idZona, nombreZona: z.nombreZona })),
    })),
    pagos: p.pagos.map((pg) => ({
      idPago: pg.idPago,
      tipo: pg.tipo,
      monto: n(pg.monto),
      medio: pg.medio,
      estado: pg.estado ?? 'VERIFICADO',
      referencia: pg.referencia ?? null,
      fecha: pg.fecha,
    })),
  };
}

export const prendaJson = (p: Prenda) => ({ ...p, precioBase: n(p.precioBase), enUso: Boolean(p.enUso) });
export const zonaJson = (z: ZonaImpresion) => ({ ...z, recargoPrecio: n(z.recargoPrecio), enUso: Boolean(z.enUso) });
export const escalaJson = (e: EscalaDescuento) => ({ ...e, porcentaje: n(e.porcentaje), enUso: Boolean(e.enUso) });

export function reporteJson(r: ReporteVentas) {
  return {
    ...r,
    totalVendido: n(r.totalVendido),
    totalCobrado: n(r.totalCobrado),
    saldoPorCobrar: n(r.saldoPorCobrar),
    porPrenda: r.porPrenda.map((f) => ({ ...f, monto: n(f.monto) })),
    porDia: r.porDia.map((f) => ({ ...f, total: n(f.total) })),
  };
}
