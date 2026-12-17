import { EstadoPedido } from '../../domain/estado-pedido';
import { Bitacora, Notificador, PedidoRepositorio, Reloj } from '../ports';

export interface ResultadoVencimiento {
  revisados: number;
  vencidos: string[];
}

export class VencerCotizaciones {
  constructor(
    private readonly pedidos: PedidoRepositorio,
    private readonly notificador: Notificador,
    private readonly reloj: Reloj,
    private readonly bitacora?: Bitacora,
  ) {}

  async ejecutar(): Promise<ResultadoVencimiento> {
    const ahora = this.reloj.ahora();
    const candidatos = await this.pedidos.listar({
      estados: [EstadoPedido.ENVIADA, EstadoPedido.ACEPTADA],
    });
    const guardados = [];
    for (const pedido of candidatos) {
      if (pedido.vencerSiCorresponde(ahora)) {
        guardados.push(await this.pedidos.guardar(pedido));
      }
    }
    await Promise.allSettled(guardados.map((g) => this.notificador.cotizacionVencida(g)));
    const vencidos = guardados.map((g) => g.idPedido as string);
    if (this.bitacora && vencidos.length > 0) {
      await this.bitacora.registrarLote(
        vencidos.map((id) => ({
          accion: 'COTIZACION_VENCIDA',
          recurso: 'pedido',
          idRecurso: id,
          idUsuario: null,
          rol: 'SISTEMA',
        })),
      );
    }
    return { revisados: candidatos.length, vencidos };
  }
}
