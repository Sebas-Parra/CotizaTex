import { EstadoPedido } from '../../domain/estado-pedido';
import { Notificador, PedidoRepositorio, Reloj } from '../ports';

export interface ResultadoVencimiento {
  revisados: number;
  vencidos: string[];
}

/** RF-14 / RN-06: marca «Vencida» toda cotización sin anticipo cuya vigencia de 15 días expiró. */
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
    const vencidos: string[] = [];
    for (const pedido of candidatos) {
      if (pedido.vencerSiCorresponde(ahora)) {
        const guardado = await this.pedidos.guardar(pedido);
        await this.notificador.cotizacionVencida(guardado);
        vencidos.push(guardado.idPedido as string);
      }
    }
    return { revisados: candidatos.length, vencidos };
  }
}
