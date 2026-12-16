import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import { CodigoError, ErrorDominio } from '../../../domain/errores';

const ESTADOS: Record<CodigoError, number> = {
  VALIDACION: HttpStatus.BAD_REQUEST,
  NO_ENCONTRADO: HttpStatus.NOT_FOUND,
  CONFLICTO: HttpStatus.CONFLICT,
  REGLA_NEGOCIO: HttpStatus.UNPROCESSABLE_ENTITY,
  ACCESO_DENEGADO: HttpStatus.FORBIDDEN,
  NO_DISPONIBLE: HttpStatus.SERVICE_UNAVAILABLE,
};

/** Traduce los errores de dominio y de Nest a un cuerpo uniforme { statusCode, mensaje, detalles? }. */
@Catch()
export class ErroresFilter implements ExceptionFilter {
  private readonly log = new Logger(ErroresFilter.name);

  catch(error: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();

    if (error instanceof ErrorDominio) {
      const status = ESTADOS[error.codigo];
      res.status(status).json({ statusCode: status, mensaje: error.message });
      return;
    }
    if (error instanceof HttpException) {
      const status = error.getStatus();
      const cuerpo = error.getResponse();
      const mensaje =
        typeof cuerpo === 'object' && cuerpo !== null && 'message' in cuerpo
          ? (cuerpo as { message: unknown }).message
          : error.message;
      res.status(status).json({
        statusCode: status,
        mensaje: Array.isArray(mensaje) ? 'Datos inválidos' : mensaje,
        ...(Array.isArray(mensaje) ? { detalles: mensaje } : {}),
      });
      return;
    }
    this.log.error(error instanceof Error ? error.stack : String(error));
    res.status(500).json({ statusCode: 500, mensaje: 'Error interno del servidor' });
  }
}
