import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';
import { Bitacora, Notificador, TOKENS } from '../../application/ports';
import { Pedido } from '../../domain/pedido';
import { config } from '../config';
import { DirectorioUsuariosClient } from '../http/directorio-usuarios.client';

function fecha(d: Date | null): string {
  return d
    ? d.toLocaleDateString('es-EC', {
        timeZone: config.zonaHoraria,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : '-';
}

export const TRANSPORTE_CORREO = Symbol('TransporteCorreo');

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

function codigo(p: Pedido): string {
  return (p.idPedido ?? '').slice(0, 8).toUpperCase();
}

function escaparHtml(valor: string): string {
  return valor
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function plantillaHtml({
  titulo,
  saludo,
  parrafos,
  datos,
  textoBoton,
  urlBoton,
  notaPie,
}: {
  titulo: string;
  saludo: string;
  parrafos: string[];
  datos: Array<[string, string]>;
  textoBoton: string;
  urlBoton: string;
  notaPie: string;
}): string {
  const filasDatos = datos
    .map(
      ([etiqueta, valor]) =>
        `<tr><td style="padding:8px 12px;border-bottom:1px solid #EEE6E3;color:#6E5A53;font-size:13px;">${escaparHtml(etiqueta)}</td><td style="padding:8px 12px;border-bottom:1px solid #EEE6E3;color:#271A16;font-size:14px;font-weight:700;text-align:right;">${escaparHtml(valor)}</td></tr>`,
    )
    .join('');
  const cuerpoParrafos = parrafos
    .map((p) => `<p style="margin:0 0 12px;color:#473832;font-size:14px;line-height:1.6;">${escaparHtml(p)}</p>`)
    .join('');
  const urlSegura = escaparHtml(urlBoton);

  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#EEE6E3;font-family:Segoe UI,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #DFD3CE;">
    <tr>
      <td style="background:#271A16;padding:22px 28px;">
        <span style="display:inline-block;background:#DEBB96;color:#271A16;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;padding:4px 10px;border-radius:999px;">CotizaTex · Estudio textil</span>
        <h1 style="margin:12px 0 0;color:#EEE6E3;font-size:20px;font-weight:700;">${escaparHtml(titulo)}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <p style="margin:0 0 14px;color:#271A16;font-size:15px;font-weight:700;">${escaparHtml(saludo)}</p>
        ${cuerpoParrafos}
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0;background:#FAF7F5;border:1px solid #E8DDD8;border-radius:12px;border-collapse:separate;">
          ${filasDatos}
        </table>
        <table role="presentation" cellspacing="0" cellpadding="0" style="margin:22px 0 18px;">
          <tr>
            <td style="background:#271A16;border-radius:10px;">
              <a href="${urlSegura}" style="display:inline-block;padding:12px 22px;color:#EEE6E3;text-decoration:none;font-size:14px;font-weight:700;">${escaparHtml(textoBoton)}</a>
            </td>
          </tr>
        </table>
        <p style="margin:0;color:#7B6861;font-size:12px;line-height:1.5;">${escaparHtml(notaPie)}</p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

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
    const cod = codigo(pedido);
    const total = `$${pedido.total.toFixed(2)}`;
    const anticipo = `$${pedido.anticipoMinimo.toFixed(2)}`;
    const vigencia = fecha(pedido.fechaVencimiento);
    const url = `${config.appUrl}/cliente/pedidos/${pedido.idPedido}`;

    await this.enviar(
      pedido,
      `CotizaTex · Tu cotización ${cod} está lista`,
      (nombre) =>
        [
          `Hola ${nombre},`,
          '',
          `Te enviamos la cotización de tu pedido ${cod} por un total de ${total} (IVA incluido).`,
          `Anticipo mínimo para aprobarla: ${anticipo}.`,
          `Es válida hasta el ${vigencia}.`,
          '',
          `Revísala y acéptala o recházala aquí: ${url}`,
        ].join('\n'),
      (nombre) =>
        plantillaHtml({
          titulo: `Cotización #${cod} lista`,
          saludo: `Hola ${nombre},`,
          parrafos: [
            `Adjuntamos el documento oficial en PDF de tu pedido #${cod}. Revisa el detalle y decide si deseas aprobarla para iniciar la producción.`,
          ],
          datos: [
            ['Total (IVA incluido)', total],
            ['Anticipo mínimo (50 %)', anticipo],
            ['Válida hasta', vigencia],
          ],
          textoBoton: 'Ver y responder cotización',
          urlBoton: url,
          notaPie: 'También encontrarás el PDF completo adjunto en este correo.',
        }),
      [{ filename: `cotizacion-${cod}.pdf`, content: pdf, contentType: 'application/pdf' }],
    );
  }

  async cotizacionVencida(pedido: Pedido): Promise<void> {
    const cod = codigo(pedido);
    const vigencia = fecha(pedido.fechaVencimiento);
    const url = `${config.appUrl}/cliente/pedido/nuevo`;

    await this.enviar(
      pedido,
      `CotizaTex · La cotización ${cod} venció`,
      (nombre) =>
        [
          `Hola ${nombre},`,
          '',
          `La cotización ${cod} venció el ${vigencia} sin registrar el anticipo del 50 %.`,
          `Si aún te interesa, arma un nuevo pedido en ${url}`,
        ].join('\n'),
      (nombre) =>
        plantillaHtml({
          titulo: `Cotización #${cod} vencida`,
          saludo: `Hola ${nombre},`,
          parrafos: [
            `Tu cotización #${cod} superó su fecha límite sin que se registrara el anticipo del 50 %.`,
            'Cuando desees retomarlo, puedes generar una nueva cotización en pocos minutos con las tarifas vigentes.',
          ],
          datos: [
            ['Pedido', `#${cod}`],
            ['Fecha de vencimiento', vigencia],
          ],
          textoBoton: 'Armar nuevo pedido',
          urlBoton: url,
          notaPie: 'Gracias por cotizar con CotizaTex.',
        }),
    );
  }

  async pedidoListo(pedido: Pedido): Promise<void> {
    const cod = codigo(pedido);
    const saldo = `$${pedido.saldoPendiente.toFixed(2)}`;
    const url = `${config.appUrl}/cliente/pedidos/${pedido.idPedido}`;

    await this.enviar(
      pedido,
      `CotizaTex · Tu pedido ${cod} está listo`,
      (nombre) =>
        [
          `Hola ${nombre},`,
          '',
          `¡Tu pedido ${cod} está listo para la entrega!`,
          `Saldo pendiente a cancelar: ${saldo}.`,
          `Detalle: ${url}`,
        ].join('\n'),
      (nombre) =>
        plantillaHtml({
          titulo: `¡Tu pedido #${cod} está listo!`,
          saludo: `Hola ${nombre},`,
          parrafos: [
            `Hemos terminado la sublimación y el control de calidad de tu pedido #${cod}. Ya está listo para entrega.`,
          ],
          datos: [
            ['Estado actual', 'Listo para entrega'],
            ['Saldo pendiente', saldo],
          ],
          textoBoton: 'Ver detalle del pedido',
          urlBoton: url,
          notaPie: 'Al cancelar el saldo pendiente registraremos la entrega final de tu pedido.',
        }),
    );
  }

  private async enviar(
    pedido: Pedido,
    asunto: string,
    cuerpoTexto: (nombre: string) => string,
    cuerpoHtml: (nombre: string) => string,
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
            text: cuerpoTexto(contacto.nombres),
            html: cuerpoHtml(contacto.nombres),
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
