import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { VencerCotizaciones } from '../../application/use-cases/vencer-cotizaciones.use-case';

/** RF-14: tarea programada diaria (00:05, hora de Ecuador). */
@Injectable()
export class VencimientoJob {
  private readonly log = new Logger(VencimientoJob.name);

  constructor(private readonly vencer: VencerCotizaciones) {}

  @Cron('5 0 * * *', { name: 'vencer-cotizaciones', timeZone: 'America/Guayaquil' })
  async ejecutar(): Promise<void> {
    const r = await this.vencer.ejecutar();
    this.log.log(`Vencimiento diario: ${r.revisados} revisadas, ${r.vencidos.length} vencidas`);
  }
}
