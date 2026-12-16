import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';
import { Bitacora, Notificador, TOKENS } from '../../application/ports';
import { Pedido } from '../../domain/pedido';
import { config } from '../config';
import { DirectorioUsuariosClient } from '../http/directorio-usuarios.client';

function fecha(d: Date | null): string {
  return d ? d.toLocaleDateString('es-EC', { timeZone: config.zonaHoraria, dateStyle: 'long' }) : '-';
}

/** Permite inyectar un transporte SMTP simulado en las pruebas. */
export const TRANSPORTE_CORREO = Symbol('TransporteCorreo');

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

function codigo(p: Pedido): string {
  return (p.idPedido ?? '').slice(0, 8).toUpperCase();
}

/**
 * RF-06 y RF-10: correos al cliente vía SMTP (Mailpit en local). Nunca lanza errores.
 * Cada correo se intenta hasta `config.correoIntentos` veces; si todos fallan, se registra CORREO_FALLIDO
 * en la bitácora para que el administrador lo vea (el cliente igual puede descargar el PDF desde la web).
 */
@Injectable()
export class CorreoNotificador implements Notificador {
  private readonly log = new Logger(CorreoNotificador.name);
  private readonly transporte: Transporter;

  constructor(
    private readonly directorio: DirectorioUsuariosClient,
    @Inject(TOKENS.Bitacora) private readonly bitacora: Bitacora,
    @Optional() @Inject(TRANSPORTE_CORREO) transporte?: Transporter,
  ) {
    this.transporte =
      transporte ?? nodemailer.createTransport({ host: config.smtpHost, port: config.smtpPort, secure: false });
  }

  async cotizacionEnviada(pedido: Pedido, pdf: Buffer): Promise<void> {
    await this.enviar(
      pedido,
      `CotizaTex · Tu cotización ${codigo(pedido)} está lista`,
      (nombre) =>
        [
          `Hola ${nombre},`,
          '',
          `Te enviamos la cotización de tu pedido ${codigo(pedido)} por un total de $${pedido.total.toFixed(2)} (IVA incluido).`,
          `Anticipo mínimo para aprobarla: $${pedido.anticipoMinimo.toFixed(2)}.`,
          `Es válida hasta el ${fecha(pedido.fechaVencimiento)}.`,
          '',
          `Revísala y acéptala o recházala aquí: ${config.appUrl}/cliente/pedidos/${pedido.idPedido}`,
        ].join('\n'),
      [{ filename: `cotizacion-${codigo(pedido)}.pdf`, content: pdf, contentType: 'application/pdf' }],
    );
  }

  async cotizacionVencida(pedido: Pedido): Promise<void> {
    await this.enviar(pedido, `CotizaTex · La cotización ${codigo(pedido)} venció`, (nombre) =>
      [
        `Hola ${nombre},`,
        '',
        `La cotización ${codigo(pedido)} venció el ${fecha(pedido.fechaVencimiento)} sin registrar el anticipo del 50 %.`,
        `Si aún te interesa, arma un nuevo pedido en ${config.appUrl}/cliente/pedido/nuevo`,
      ].join('\n'),
    );
  }

  async pedidoListo(pedido: Pedido): Promise<void> {
    await this.enviar(pedido, `CotizaTex · Tu pedido ${codigo(pedido)} está listo`, (nombre) =>
      [
        `Hola ${nombre},`,
        '',
        `¡Tu pedido ${codigo(pedido)} está listo para la entrega!`,
        `Saldo pendiente a cancelar: $${pedido.saldoPendiente.toFixed(2)}.`,
        `Detalle: ${config.appUrl}/cliente/pedidos/${pedido.idPedido}`,
      ].join('\n'),
    );
  }

  private async enviar(
    pedido: Pedido,
    asunto: string,
    cuerpo: (nombre: string) => string,
    adjuntos: nodemailer.SendMailOptions['attachments'] = [],
  ): Promise<void> {
    let ultimoError = 'sin datos de contacto del cliente';
    for (let intento = 1; intento <= config.correoIntentos; intento++) {
      try {
        const contacto = await this.directorio.contacto(pedido.idCliente);
        if (contacto) {
          await this.transporte.sendMail({
            from: config.mailFrom,
            to: contacto.correo,
            subject: asunto,
            text: cuerpo(contacto.nombres),
            attachments: adjuntos,
          });
          return;
        }
      } catch (e) {
        ultimoError = (e as Error).message;
      }
      this.log.warn(`Intento ${intento}/${config.correoIntentos} fallido para «${asunto}»: ${ultimoError}`);
      if (intento < config.correoIntentos) await esperar(config.correoEsperaMs * intento);
    }
    this.log.error(`No se pudo enviar «${asunto}» tras ${config.correoIntentos} intentos`);
    // Sin el correo del cliente en la bitácora (LOPDP): basta el pedido y el asunto.
    await this.bitacora.registrar({
      accion: 'CORREO_FALLIDO',
      recurso: 'pedido',
      idRecurso: pedido.idPedido,
      idUsuario: null,
      rol: 'SISTEMA',
      detalle: { asunto, intentos: config.correoIntentos, error: ultimoError.slice(0, 200) },
    });
  }
}
