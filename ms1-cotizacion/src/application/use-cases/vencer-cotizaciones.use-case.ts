import { EstadoPedido } from '../../domain/estado-pedido';
import { Notificador, PedidoRepositorio, Reloj } from '../ports';

export interface ResultadoVencimiento {
  revisados: number;
  vencidos: string[];
}

export class VencerCotizaciones {
  constructor(
    private readonly pedidos: PedidoRepositorio,
    private readonly notificador: Notificador,
    private readonly reloj: Reloj,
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
    return { revisados: candidatos.length, vencidos: guardados.map((g) => g.idPedido as string) };
  }
}
