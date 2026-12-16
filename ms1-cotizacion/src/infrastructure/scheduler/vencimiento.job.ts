import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Bitacora, TOKENS } from '../../application/ports';
import { VencerCotizaciones } from '../../application/use-cases/vencer-cotizaciones.use-case';

/** RF-14: tarea programada diaria (00:05, hora de Ecuador). */
@Injectable()
export class VencimientoJob {
  private readonly log = new Logger(VencimientoJob.name);

  constructor(
    private readonly vencer: VencerCotizaciones,
    @Inject(TOKENS.Bitacora) private readonly bitacora: Bitacora,
  ) {}

  @Cron('5 0 * * *', { name: 'vencer-cotizaciones', timeZone: 'America/Guayaquil' })
  async ejecutar(): Promise<void> {
    const r = await this.vencer.ejecutar();
    for (const id of r.vencidos) {
      await this.bitacora.registrar({
        accion: 'COTIZACION_VENCIDA',
        recurso: 'pedido',
        idRecurso: id,
        idUsuario: null,
        rol: 'SISTEMA',
      });
    }
    this.log.log(`Vencimiento diario: ${r.revisados} revisadas, ${r.vencidos.length} vencidas`);
  }
}
