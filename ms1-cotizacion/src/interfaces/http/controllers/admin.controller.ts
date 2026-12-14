import { Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROLES } from '../../../application/ports';
import { GenerarReporteVentas } from '../../../application/use-cases/reporte-ventas.use-case';
import { VencerCotizaciones } from '../../../application/use-cases/vencer-cotizaciones.use-case';
import { ReporteQueryDto } from '../dto/dtos';
import { Roles } from '../guards/auth';
import { reporteJson } from '../presentadores';

/** Las fechas del reporte se interpretan en hora de Ecuador (UTC-5). */
const inicioDia = (f: string) => new Date(`${f}T00:00:00.000-05:00`);
const finDia = (f: string) => new Date(`${f}T23:59:59.999-05:00`);

@ApiTags('Administración')
@ApiBearerAuth()
@Controller()
export class AdminController {
  constructor(
    private readonly vencer: VencerCotizaciones,
    private readonly reporte: GenerarReporteVentas,
  ) {}

  @Post('tareas/vencer-cotizaciones')
  @HttpCode(200)
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'RF-14: ejecuta manualmente la tarea diaria de vencimiento' })
  ejecutarVencimiento() {
    return this.vencer.ejecutar();
  }

  @Get('reportes/ventas')
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'RF-07: reporte de ventas por periodo' })
  async ventas(@Query() q: ReporteQueryDto) {
    return reporteJson(await this.reporte.ejecutar(inicioDia(q.desde), finDia(q.hasta)));
  }
}
