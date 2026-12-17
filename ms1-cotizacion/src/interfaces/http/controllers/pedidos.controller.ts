import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { ROLES, UsuarioActual } from '../../../application/ports';
import { ConsultarPedidos } from '../../../application/use-cases/consultar-pedidos.use-case';
import { ActualizarPedido, CalcularCotizacion, CrearPedido } from '../../../application/use-cases/cotizar.use-cases';
import {
  CambiarEstadoProduccion,
  ConfirmarCotizacion,
  ConsultarPagoQr,
  EnviarCotizacion,
  ObtenerPdfCotizacion,
  RechazarPago,
  RegistrarPago,
  RegistrarTransferenciaQr,
  ResponderCotizacion,
  SolicitarRevision,
  VerificarPago,
} from '../../../application/use-cases/flujo-pedido.use-cases';
import { dinero } from '../../../domain/dinero';
import { NombreEstado } from '../../../domain/estado-pedido';
import { CambioEstadoDto, PagoDto, PedidoDto, TransferenciaQrDto } from '../dto/dtos';
import { Auditar } from '../auditoria.interceptor';
import { Publico, Roles, Usuario } from '../guards/auth';
import { cotizacionJson, pedidoJson } from '../presentadores';

const Id = () => Param('id', new ParseUUIDPipe({ version: '4' }));
const IdPago = () => Param('idPago', new ParseUUIDPipe({ version: '4' }));

@ApiTags('Pedidos y cotizaciones')
@ApiBearerAuth()
@Controller()
export class PedidosController {
  constructor(
    private readonly calcular: CalcularCotizacion,
    private readonly crear: CrearPedido,
    private readonly actualizar: ActualizarPedido,
    private readonly consultar: ConsultarPedidos,
    private readonly revision: SolicitarRevision,
    private readonly confirmar: ConfirmarCotizacion,
    private readonly enviar: EnviarCotizacion,
    private readonly responder: ResponderCotizacion,
    private readonly pagar: RegistrarPago,
    private readonly verificarPagoUc: VerificarPago,
    private readonly rechazarPagoUc: RechazarPago,
    private readonly transferenciaQrUc: RegistrarTransferenciaQr,
    private readonly consultaQrUc: ConsultarPagoQr,
    private readonly produccion: CambiarEstadoProduccion,
    private readonly pdf: ObtenerPdfCotizacion,
  ) {}

  @Post('calcular')
  @HttpCode(200)
  @ApiOperation({ summary: 'RF-01: calcula el total en el servidor sin guardar (ignora precios enviados)' })
  async calcularTotal(@Body() dto: PedidoDto) {
    return cotizacionJson(await this.calcular.ejecutar(dto.detalles));
  }

  @Post('pedidos')
  @Roles(ROLES.CLIENTE)
  @ApiOperation({ summary: 'Crea el pedido en «Borrador» (RN-05)' })
  async crearPedido(@Usuario() u: UsuarioActual, @Body() dto: PedidoDto) {
    return pedidoJson(await this.crear.ejecutar(u, dto.detalles));
  }

  @Put('pedidos/:id')
  @Roles(ROLES.CLIENTE)
  @ApiOperation({ summary: 'Edita un pedido en «Borrador»' })
  async editar(@Usuario() u: UsuarioActual, @Id() id: string, @Body() dto: PedidoDto) {
    return pedidoJson(await this.actualizar.ejecutar(u, id, dto.detalles));
  }

  @Get('pedidos/mios')
  @Roles(ROLES.CLIENTE)
  @ApiOperation({ summary: 'RF-11: pedidos del cliente autenticado' })
  async mios(@Usuario() u: UsuarioActual) {
    return (await this.consultar.listarMios(u)).map(pedidoJson);
  }

  @Get('pedidos')
  @Roles(ROLES.ADMIN, ROLES.PRODUCCION)
  @ApiQuery({ name: 'estado', required: false, description: 'Uno o varios estados separados por coma' })
  @ApiOperation({ summary: 'Lista de pedidos para el personal' })
  async listar(@Query('estado') estado?: string) {
    const estados = estado
      ? estado
          .split(',')
          .map((e) => e.trim())
          .filter(Boolean)
      : [];
    return (await this.consultar.listar(estados)).map(pedidoJson);
  }

  @Get('pedidos/:id')
  @ApiOperation({ summary: 'Detalle del pedido (dueño, ADMIN o PRODUCCION). Lo usa MS3 para validar pertenencia' })
  async obtener(@Usuario() u: UsuarioActual, @Id() id: string) {
    return pedidoJson(await this.consultar.obtener(u, id));
  }

  @Post('pedidos/:id/solicitar-revision')
  @HttpCode(200)
  @Roles(ROLES.CLIENTE)
  @ApiOperation({ summary: 'Borrador → Por revisar' })
  async solicitarRevision(@Usuario() u: UsuarioActual, @Id() id: string) {
    return pedidoJson(await this.revision.ejecutar(u, id));
  }

  @Post('pedidos/:id/confirmar')
  @HttpCode(200)
  @Roles(ROLES.CLIENTE)
  @Auditar('COTIZACION_ACEPTADA', 'pedido')
  @ApiOperation({ summary: 'Confirma cotización directamente: genera PDF, envía correo y pasa a Aceptada' })
  async confirmarCotizacion(@Usuario() u: UsuarioActual, @Id() id: string) {
    return pedidoJson(await this.confirmar.ejecutar(u, id));
  }

  @Post('pedidos/:id/enviar')
  @HttpCode(200)
  @Roles(ROLES.ADMIN)
  @Auditar('COTIZACION_ENVIADA', 'pedido')
  @ApiOperation({ summary: 'RF-06: Por revisar → Enviada; genera PDF y lo envía por correo' })
  async enviarCotizacion(@Id() id: string) {
    return pedidoJson(await this.enviar.ejecutar(id));
  }

  @Post('pedidos/:id/aceptar')
  @HttpCode(200)
  @Roles(ROLES.CLIENTE)
  @Auditar('COTIZACION_ACEPTADA', 'pedido')
  @ApiOperation({ summary: 'RF-05: el cliente acepta la cotización' })
  async aceptar(@Usuario() u: UsuarioActual, @Id() id: string) {
    return pedidoJson(await this.responder.aceptar(u, id));
  }

  @Post('pedidos/:id/rechazar')
  @HttpCode(200)
  @Roles(ROLES.CLIENTE)
  @Auditar('COTIZACION_RECHAZADA', 'pedido')
  @ApiOperation({ summary: 'RN-07: el cliente rechaza la cotización' })
  async rechazar(@Usuario() u: UsuarioActual, @Id() id: string) {
    return pedidoJson(await this.responder.rechazar(u, id));
  }

  @Post('pedidos/:id/pagos')
  @Roles(ROLES.ADMIN)
  @Auditar('PAGO_REGISTRADO', 'pedido')
  @ApiOperation({ summary: 'RN-08/RN-09: registra anticipo o saldo' })
  async registrarPago(@Id() id: string, @Body() dto: PagoDto) {
    return pedidoJson(await this.pagar.ejecutar(id, { tipo: dto.tipo, medio: dto.medio, monto: dinero(dto.monto) }));
  }

  @Get('pedidos/:id/pagos')
  @ApiOperation({ summary: 'Historial de pagos del pedido' })
  async pagos(@Usuario() u: UsuarioActual, @Id() id: string) {
    return pedidoJson(await this.consultar.obtener(u, id)).pagos;
  }

  @Post('pedidos/:id/pagos/:idPago/verificar')
  @HttpCode(200)
  @Roles(ROLES.ADMIN)
  @Auditar('PAGO_VERIFICADO', 'pedido')
  @ApiOperation({
    summary: 'Verifica una transferencia pendiente y actualiza el estado del pedido si cubre el anticipo',
  })
  async verificarPago(@Id() id: string, @IdPago() idPago: string) {
    return pedidoJson(await this.verificarPagoUc.ejecutar(id, idPago));
  }

  @Post('pedidos/:id/pagos/:idPago/rechazar')
  @HttpCode(200)
  @Roles(ROLES.ADMIN)
  @Auditar('PAGO_RECHAZADO', 'pedido')
  @ApiOperation({ summary: 'Rechaza una transferencia pendiente que no ingresó en cuenta' })
  async rechazarPago(@Id() id: string, @IdPago() idPago: string) {
    return pedidoJson(await this.rechazarPagoUc.ejecutar(id, idPago));
  }

  @Get('pagos-qr/:id')
  @Publico()
  @ApiOperation({ summary: 'Consulta el resumen seguro y cuenta Deuna para pagar mediante QR móvil' })
  consultarQr(@Id() id: string) {
    return this.consultaQrUc.ejecutar(id);
  }

  @Post('pagos-qr/:id')
  @Publico()
  @Auditar('TRANSFERENCIA_ENVIADA', 'pedido')
  @ApiOperation({ summary: 'Registra una transferencia simulada por QR en estado PENDIENTE de validación' })
  async registrarQr(@Id() id: string, @Body() dto: TransferenciaQrDto) {
    const r = await this.transferenciaQrUc.ejecutar(id, dinero(dto.monto), dto.referencia);
    return {
      idPedido: r.pedido.idPedido,
      pedido: pedidoJson(r.pedido),
      pago: {
        idPago: r.pago.idPago,
        tipo: r.pago.tipo,
        monto: Number(r.pago.monto.toFixed(2)),
        medio: r.pago.medio,
        estado: r.pago.estado ?? 'PENDIENTE',
        referencia: r.pago.referencia ?? null,
        fecha: r.pago.fecha,
      },
    };
  }

  @Patch('pedidos/:id/estado')
  @Roles(ROLES.PRODUCCION, ROLES.ADMIN)
  @Auditar('ESTADO_PEDIDO', 'pedido')
  @ApiOperation({ summary: 'RF-05: En producción → Listo → Entregado (RN-09: entrega con saldo 0)' })
  async cambiarEstado(@Id() id: string, @Body() dto: CambioEstadoDto) {
    return pedidoJson(await this.produccion.ejecutar(id, dto.estado as NombreEstado));
  }

  @Get('pedidos/:id/pdf')
  @ApiOperation({ summary: 'RF-06: descarga el PDF de la cotización' })
  async descargarPdf(@Usuario() u: UsuarioActual, @Id() id: string, @Res({ passthrough: true }) res: Response) {
    const buffer = await this.pdf.ejecutar(u, id);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="cotizacion-${id.slice(0, 8)}.pdf"`,
    });
    return new StreamableFile(buffer);
  }
}
