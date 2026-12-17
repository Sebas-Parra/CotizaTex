import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { FiltroPedidos, PedidoRepositorio } from '../../application/ports';
import { DetallePedido } from '../../domain/pedido';
import { dinero } from '../../domain/dinero';
import { estadoPorId, idEstado } from '../../domain/estado-pedido';
import { EstadoPago, MedioPago, Pago, Pedido, TipoPago } from '../../domain/pedido';
import { PrismaService } from './prisma.service';

const INCLUIR = {
  detalles: { include: { prenda: true, zonas: { include: { zona: true } } }, orderBy: { talla: 'asc' } },
  pagos: { orderBy: { fecha: 'asc' } },
} satisfies Prisma.PedidoInclude;

type PedidoConRelaciones = Prisma.PedidoGetPayload<{ include: typeof INCLUIR }>;

function aDominio(r: PedidoConRelaciones): Pedido {
  return Pedido.reconstruir({
    idPedido: r.idPedido,
    idCliente: r.idCliente,
    estado: estadoPorId(r.idEstado),
    fechaCreacion: r.fechaCreacion,
    subtotal: dinero(r.subtotal.toString()),
    descuentoAplicado: dinero(r.descuentoAplicado.toString()),
    iva: dinero(r.iva.toString()),
    total: dinero(r.total.toString()),
    anticipoPagado: dinero(r.anticipoPagado.toString()),
    saldoPagado: dinero(r.saldoPagado.toString()),
    fechaEnvio: r.fechaEnvio,
    fechaVencimiento: r.fechaVencimiento,
    detalles: r.detalles.map(
      (d): DetallePedido => ({
        idDetalle: d.idDetalle,
        idPrenda: d.idPrenda,
        nombrePrenda: d.prenda.nombrePrenda,
        color: d.color,
        talla: d.talla,
        cantidad: d.cantidad,
        precioUnitario: dinero(d.precioUnitario.toString()),
        subtotalLinea: dinero(d.subtotalLinea.toString()),
        zonas: d.zonas
          .map((z) => ({
            idZona: z.zona.idZona,
            nombreZona: z.zona.nombreZona,
            recargoPrecio: dinero(z.zona.recargoPrecio.toString()),
          }))
          .sort((a, b) => a.idZona - b.idZona),
      }),
    ),
    pagos: r.pagos.map(
      (p): Pago => ({
        idPago: p.idPago,
        tipo: p.tipo as TipoPago,
        monto: dinero(p.monto.toString()),
        medio: p.medio as MedioPago,
        estado: (p.estado as EstadoPago) ?? 'VERIFICADO',
        referencia: p.referencia ?? null,
        fecha: p.fecha,
      }),
    ),
  });
}

function detallesCreate(detalles: readonly DetallePedido[]): Prisma.DetallePedidoCreateWithoutPedidoInput[] {
  return detalles.map((d) => ({
    prenda: { connect: { idPrenda: d.idPrenda } },
    color: d.color,
    talla: d.talla,
    cantidad: d.cantidad,
    precioUnitario: d.precioUnitario.toFixed(2),
    subtotalLinea: d.subtotalLinea.toFixed(2),
    zonas: { create: d.zonas.map((z) => ({ zona: { connect: { idZona: z.idZona } } })) },
  }));
}

function camposPedido(p: Pedido) {
  return {
    idEstado: idEstado(p.estado),
    subtotal: p.subtotal.toFixed(2),
    descuentoAplicado: p.descuentoAplicado.toFixed(2),
    iva: p.iva.toFixed(2),
    total: p.total.toFixed(2),
    anticipoPagado: p.anticipoPagado.toFixed(2),
    saldoPagado: p.saldoPagado.toFixed(2),
    fechaEnvio: p.fechaEnvio,
    fechaVencimiento: p.fechaVencimiento,
  };
}

@Injectable()
export class PrismaPedidoRepositorio implements PedidoRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async crear(pedido: Pedido): Promise<Pedido> {
    const creado = await this.prisma.pedido.create({
      data: {
        idCliente: pedido.idCliente,
        fechaCreacion: pedido.fechaCreacion,
        ...camposPedido(pedido),
        detalles: { create: detallesCreate(pedido.detalles) },
      },
      include: INCLUIR,
    });
    return aDominio(creado);
  }

  async guardar(
    pedido: Pedido,
    opciones: { reemplazarDetalles?: boolean; pagoNuevo?: Pago; pagoActualizado?: Pago } = {},
  ): Promise<Pedido> {
    const id = pedido.idPedido as string;
    const actualizado = await this.prisma.$transaction(async (tx) => {
      if (opciones.reemplazarDetalles) {
        await tx.detallePedido.deleteMany({ where: { idPedido: id } });
      }
      if (opciones.pagoNuevo) {
        const pago = opciones.pagoNuevo;
        await tx.pago.create({
          data: {
            idPedido: id,
            tipo: pago.tipo,
            monto: pago.monto.toFixed(2),
            medio: pago.medio,
            estado: pago.estado ?? 'VERIFICADO',
            referencia: pago.referencia ?? null,
            fecha: pago.fecha,
          },
        });
      }
      if (opciones.pagoActualizado) {
        const pago = opciones.pagoActualizado;
        await tx.pago.update({
          where: { idPago: pago.idPago as string },
          data: { estado: pago.estado ?? 'VERIFICADO' },
        });
      }
      await tx.pedido.update({
        where: { idPedido: id },
        data: {
          ...camposPedido(pedido),
          ...(opciones.reemplazarDetalles ? { detalles: { create: detallesCreate(pedido.detalles) } } : {}),
        },
      });
      if (opciones.pagoNuevo || opciones.pagoActualizado) {
        const sumas = await tx.pago.groupBy({
          by: ['tipo'],
          where: { idPedido: id, estado: 'VERIFICADO' },
          _sum: { monto: true },
        });
        const suma = (tipo: string) => sumas.find((s) => s.tipo === tipo)?._sum.monto ?? new Prisma.Decimal(0);
        await tx.pedido.update({
          where: { idPedido: id },
          data: { anticipoPagado: suma('ANTICIPO'), saldoPagado: suma('SALDO') },
        });
      }
      return tx.pedido.findUniqueOrThrow({ where: { idPedido: id }, include: INCLUIR });
    });
    return aDominio(actualizado);
  }

  async obtenerPorId(idPedido: string): Promise<Pedido | null> {
    const r = await this.prisma.pedido.findUnique({ where: { idPedido }, include: INCLUIR });
    return r ? aDominio(r) : null;
  }

  async listar(filtro: FiltroPedidos): Promise<Pedido[]> {
    const filas = await this.prisma.pedido.findMany({
      where: {
        ...(filtro.idCliente ? { idCliente: filtro.idCliente } : {}),
        ...(filtro.estados?.length ? { idEstado: { in: filtro.estados.map(idEstado) } } : {}),
        ...(filtro.desde || filtro.hasta || filtro.hastaExclusivo
          ? {
              fechaCreacion: {
                ...(filtro.desde ? { gte: filtro.desde } : {}),
                ...(filtro.hastaExclusivo ? { lt: filtro.hastaExclusivo } : filtro.hasta ? { lte: filtro.hasta } : {}),
              },
            }
          : {}),
      },
      include: INCLUIR,
      orderBy: { fechaCreacion: 'desc' },
    });
    return filas.map(aDominio);
  }
}
