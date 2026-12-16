import { Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROLES } from '../../../application/ports';
import { ConsultarAuditoria } from '../../../application/use-cases/consultar-auditoria.use-case';
import { GenerarReporteVentas } from '../../../application/use-cases/reporte-ventas.use-case';
import { VencerCotizaciones } from '../../../application/use-cases/vencer-cotizaciones.use-case';
import { Auditar } from '../auditoria.interceptor';
import { AuditoriaQueryDto, ReporteQueryDto } from '../dto/dtos';
import { Roles } from '../guards/auth';
import { reporteJson } from '../presentadores';

@ApiTags('Administración')
@ApiBearerAuth()
@Controller()
export class AdminController {
  constructor(
    private readonly vencer: VencerCotizaciones,
    private readonly reporte: GenerarReporteVentas,
    private readonly auditoriaUc: ConsultarAuditoria,
  ) {}

  @Post('tareas/vencer-cotizaciones')
  @HttpCode(200)
  @Roles(ROLES.ADMIN)
  @Auditar('VENCIMIENTO_MANUAL', 'pedido')
  @ApiOperation({ summary: 'RF-14: ejecuta manualmente la tarea diaria de vencimiento' })
  ejecutarVencimiento() {
    return this.vencer.ejecutar();
  }

  @Get('reportes/ventas')
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'RF-07: reporte de ventas por periodo' })
  async ventas(@Query() q: ReporteQueryDto) {
    return reporteJson(await this.reporte.ejecutar(q.desde, q.hasta));
  }

  @Get('auditoria')
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'Política n.º 9: bitácora de acciones sensibles (más recientes primero)' })
  auditoria(@Query() q: AuditoriaQueryDto) {
    return this.auditoriaUc.listar({ accion: q.accion, idRecurso: q.idRecurso, limite: q.limite ?? 50 });
  }
}
