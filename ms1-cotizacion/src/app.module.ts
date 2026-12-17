import { Module, Provider } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { TOKENS } from './application/ports';
import { ConsultarAuditoria } from './application/use-cases/consultar-auditoria.use-case';
import { ConsultarPedidos } from './application/use-cases/consultar-pedidos.use-case';
import { ActualizarPedido, CalcularCotizacion, CrearPedido } from './application/use-cases/cotizar.use-cases';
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
} from './application/use-cases/flujo-pedido.use-cases';
import { GestionarCatalogo } from './application/use-cases/gestionar-catalogo.use-case';
import { GestionarConfiguracionPago } from './application/use-cases/gestionar-configuracion-pago.use-case';
import { GenerarReporteVentas } from './application/use-cases/reporte-ventas.use-case';
import { VencerCotizaciones } from './application/use-cases/vencer-cotizaciones.use-case';
import { JoseJwtVerificador, JWT_VERIFICADOR } from './infrastructure/auth/jwt-verificador';
import { CorreoNotificador } from './infrastructure/correo/correo.notificador';
import { DirectorioUsuariosClient } from './infrastructure/http/directorio-usuarios.client';
import { HttpVerificadorDisenos } from './infrastructure/http/verificador-disenos.client';
import { PdfKitGenerador } from './infrastructure/pdf/pdfkit.generador';
import { PrismaBitacora } from './infrastructure/prisma/prisma-bitacora';
import { PrismaCatalogoRepositorio } from './infrastructure/prisma/prisma-catalogo.repositorio';
import { PrismaConfiguracionPagoRepositorio } from './infrastructure/prisma/prisma-configuracion-pago.repositorio';
import { PrismaPedidoRepositorio } from './infrastructure/prisma/prisma-pedido.repositorio';
import { PrismaService } from './infrastructure/prisma/prisma.service';
import { VencimientoJob } from './infrastructure/scheduler/vencimiento.job';
import { AdminController } from './interfaces/http/controllers/admin.controller';
import { CatalogoController } from './interfaces/http/controllers/catalogo.controller';
import { HealthController } from './interfaces/http/controllers/health.controller';
import { PedidosController } from './interfaces/http/controllers/pedidos.controller';
import { AuditoriaInterceptor } from './interfaces/http/auditoria.interceptor';
import { ErroresFilter } from './interfaces/http/filters/errores.filter';
import { AuthGuard } from './interfaces/http/guards/auth';

const {
  PedidoRepositorio: PED,
  CatalogoRepositorio: CAT,
  Notificador: NOT,
  GeneradorPdf: PDF,
  Reloj: REL,
  ConfiguracionPagoRepositorio: CFG_PAGO,
} = TOKENS;

function casoDeUso<T>(clase: new (...args: never[]) => T, inject: unknown[]): Provider {
  return {
    provide: clase,
    useFactory: (...deps: unknown[]) => new (clase as unknown as new (...a: unknown[]) => T)(...deps),
    inject: inject as never[],
  };
}

@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [HealthController, CatalogoController, PedidosController, AdminController],
  providers: [
    PrismaService,
    DirectorioUsuariosClient,
    { provide: PED, useClass: PrismaPedidoRepositorio },
    { provide: CAT, useClass: PrismaCatalogoRepositorio },
    { provide: NOT, useClass: CorreoNotificador },
    { provide: PDF, useClass: PdfKitGenerador },
    { provide: REL, useValue: { ahora: () => new Date() } },
    { provide: JWT_VERIFICADOR, useFactory: () => new JoseJwtVerificador() },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: ErroresFilter },
    { provide: TOKENS.Bitacora, useClass: PrismaBitacora },
    { provide: TOKENS.VerificadorDisenos, useClass: HttpVerificadorDisenos },
    { provide: CFG_PAGO, useClass: PrismaConfiguracionPagoRepositorio },
    { provide: APP_INTERCEPTOR, useClass: AuditoriaInterceptor },

    casoDeUso(CalcularCotizacion, [CAT]),
    casoDeUso(CrearPedido, [CalcularCotizacion, PED, REL]),
    casoDeUso(ActualizarPedido, [CalcularCotizacion, PED]),
    casoDeUso(ConsultarPedidos, [PED]),
    casoDeUso(SolicitarRevision, [PED, TOKENS.VerificadorDisenos]),
    casoDeUso(ConfirmarCotizacion, [PED, TOKENS.VerificadorDisenos, PDF, NOT, REL]),
    casoDeUso(EnviarCotizacion, [PED, PDF, NOT, REL]),
    casoDeUso(ResponderCotizacion, [PED, REL]),
    casoDeUso(RegistrarPago, [PED, REL]),
    casoDeUso(VerificarPago, [PED, REL]),
    casoDeUso(RechazarPago, [PED]),
    casoDeUso(RegistrarTransferenciaQr, [PED, REL]),
    casoDeUso(ConsultarPagoQr, [PED, CFG_PAGO, REL]),
    casoDeUso(CambiarEstadoProduccion, [PED, NOT]),
    casoDeUso(ObtenerPdfCotizacion, [PED, PDF]),
    casoDeUso(VencerCotizaciones, [PED, NOT, REL, TOKENS.Bitacora]),
    casoDeUso(GenerarReporteVentas, [PED]),
    casoDeUso(GestionarCatalogo, [CAT]),
    casoDeUso(GestionarConfiguracionPago, [CFG_PAGO]),
    casoDeUso(ConsultarAuditoria, [TOKENS.Bitacora]),
    VencimientoJob,
  ],
})
export class AppModule {}
