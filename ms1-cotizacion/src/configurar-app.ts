import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export const PREFIJO = 'api/cotizacion';

/** Configuración compartida por main.ts y las pruebas de integración. */
export function configurarApp(app: INestApplication): void {
  app.setGlobalPrefix(PREFIJO);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // RN-05: descarta precios/totales enviados por el cliente
      forbidNonWhitelisted: false,
      transform: true,
    }),
  );
  const doc = new DocumentBuilder()
    .setTitle('CotizaTex · MS1 Cotización')
    .setDescription('Cotizaciones, pedidos, pagos, catálogo, reportes y PDF. Autenticación: JWT RS256 emitido por MS2.')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup(`${PREFIJO}/docs`, app, SwaggerModule.createDocument(app, doc));
}
