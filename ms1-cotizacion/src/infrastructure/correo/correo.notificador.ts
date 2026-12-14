import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';
import { Notificador } from '../../application/ports';
import { Pedido } from '../../domain/pedido';
import { config } from '../config';
import { DirectorioUsuariosClient } from '../http/directorio-usuarios.client';

function fecha(d: Date | null): string {
  return d ? d.toLocaleDateString('es-EC', { timeZone: config.zonaHoraria, dateStyle: 'long' }) : '-';
}

function codigo(p: Pedido): string {
  return (p.idPedido ?? '').slice(0, 8).toUpperCase();
}

/** RF-06 y RF-10: correos al cliente vía SMTP (Mailpit en local). Nunca lanza errores. */
@Injectable()
export class CorreoNotificador implements Notificador {
  private readonly log = new Logger(CorreoNotificador.name);
  private readonly transporte: Transporter;

  constructor(private readonly directorio: DirectorioUsuariosClient) {
    this.transporte = nodemailer.createTransport({ host: config.smtpHost, port: config.smtpPort, secure: false });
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
    try {
      const contacto = await this.directorio.contacto(pedido.idCliente);
      if (!contacto) return;
      await this.transporte.sendMail({
        from: config.mailFrom,
        to: contacto.correo,
        subject: asunto,
        text: cuerpo(contacto.nombres),
        attachments: adjuntos,
      });
    } catch (e) {
      this.log.error(`No se pudo enviar «${asunto}»: ${(e as Error).message}`);
    }
  }
}
