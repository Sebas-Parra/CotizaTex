import { Body, Controller, Get, HttpCode, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROLES } from '../../../application/ports';
import { ConsultarAuditoria } from '../../../application/use-cases/consultar-auditoria.use-case';
import { GestionarConfiguracionPago } from '../../../application/use-cases/gestionar-configuracion-pago.use-case';
import { GenerarReporteVentas } from '../../../application/use-cases/reporte-ventas.use-case';
import { VencerCotizaciones } from '../../../application/use-cases/vencer-cotizaciones.use-case';
import { Auditar } from '../auditoria.interceptor';
import { AuditoriaQueryDto, ConfiguracionPagoDto, ReporteQueryDto } from '../dto/dtos';
import { Publico, Roles } from '../guards/auth';
import { reporteJson } from '../presentadores';

@ApiTags('Administración')
@ApiBearerAuth()
@Controller()
export class AdminController {
  constructor(
    private readonly vencer: VencerCotizaciones,
    private readonly reporte: GenerarReporteVentas,
    private readonly auditoriaUc: ConsultarAuditoria,
    private readonly configuracionPago: GestionarConfiguracionPago,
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

  @Get('configuracion-pago')
  @Publico()
  @ApiOperation({ summary: 'Cuenta bancaria / Deuna configurada para pagos por QR' })
  obtenerConfiguracionPago() {
    return this.configuracionPago.obtener();
  }

  @Put('configuracion-pago')
  @Roles(ROLES.ADMIN)
  @Auditar('CUENTA_PAGO_EDITADA', 'configuracion')
  @ApiOperation({ summary: 'Actualiza la cuenta bancaria / Deuna para pagos por QR' })
  actualizarConfiguracionPago(@Body() dto: ConfiguracionPagoDto) {
    return this.configuracionPago.actualizar(dto);
  }
}
