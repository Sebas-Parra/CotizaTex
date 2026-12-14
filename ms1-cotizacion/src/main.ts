import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configurarApp } from './configurar-app';
import { config } from './infrastructure/config';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  configurarApp(app);
  await app.listen(config.puerto, '0.0.0.0');
  Logger.log(`MS1 escuchando en :${config.puerto} (Swagger en /api/cotizacion/docs)`, 'Bootstrap');
}

void bootstrap();
