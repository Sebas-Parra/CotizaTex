import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { GeneradorPdf } from '../../application/ports';
import { Pedido } from '../../domain/pedido';
import { config } from '../config';

const CAFE_OSCURO = '#271A16';
const CAFE = '#9D795F';
const ARENA = '#EEE6E3';

const fecha = (d: Date | null) =>
  d ? d.toLocaleDateString('es-EC', { timeZone: config.zonaHoraria, dateStyle: 'medium' }) : '-';
const usd = (v: { toFixed(n: number): string }) => `$${v.toFixed(2)}`;

/** RF-06: PDF de la cotización con el detalle, totales, anticipo y vigencia. */
@Injectable()
export class PdfKitGenerador implements GeneradorPdf {
  cotizacion(pedido: Pedido): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: 'Cotización CotizaTex' } });
      const partes: Buffer[] = [];
      doc.on('data', (b: Buffer) => partes.push(b));
      doc.on('end', () => resolve(Buffer.concat(partes)));
      doc.on('error', reject);

      const codigo = (pedido.idPedido ?? '').slice(0, 8).toUpperCase();
      doc.rect(0, 0, doc.page.width, 90).fill(CAFE_OSCURO);
      doc.fillColor('#FFFFFF').fontSize(24).font('Helvetica-Bold').text('CotizaTex', 48, 30);
      doc.fontSize(10).font('Helvetica').text('Camisetas personalizadas por sublimación', 48, 60);
      doc
        .fontSize(12)
        .font('Helvetica-Bold')
        .text(`COTIZACIÓN ${codigo}`, 0, 36, { align: 'right', width: doc.page.width - 48 });

      doc.fillColor(CAFE_OSCURO).font('Helvetica').fontSize(10).moveDown(4);
      const y0 = 110;
      doc.text(`Fecha de emisión: ${fecha(pedido.fechaEnvio ?? pedido.fechaCreacion)}`, 48, y0);
      doc.text(`Válida hasta: ${fecha(pedido.fechaVencimiento)}`, 48, y0 + 14);
      doc.text(`Estado: ${pedido.estado}`, 48, y0 + 28);

      // Tabla
      const cols = [48, 210, 280, 320, 400, 470];
      let y = y0 + 60;
      doc.rect(48, y - 4, doc.page.width - 96, 20).fill(CAFE);
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(9);
      const encabezados = ['Prenda / zonas', 'Color', 'Talla', 'Cantidad', 'P. unitario', 'Subtotal'];
      cols.forEach((x, i) => doc.text(encabezados.at(i) ?? '', x + 4, y + 2));
      y += 22;
      doc.font('Helvetica').fillColor(CAFE_OSCURO);
      pedido.detalles.forEach((d, i) => {
        if (i % 2 === 0)
          doc
            .rect(48, y - 4, doc.page.width - 96, 28)
            .fill(ARENA)
            .fillColor(CAFE_OSCURO);
        doc.text(d.nombrePrenda, cols[0] + 4, y, { width: 155 });
        doc
          .fontSize(7)
          .text(d.zonas.map((z) => z.nombreZona).join(', '), cols[0] + 4, y + 11, { width: 155 })
          .fontSize(9);
        doc.text(d.color, cols[1] + 4, y, { width: 66 });
        doc.text(d.talla, cols[2] + 4, y);
        doc.text(String(d.cantidad), cols[3] + 4, y);
        doc.text(usd(d.precioUnitario), cols[4] + 4, y);
        doc.text(usd(d.subtotalLinea), cols[5] + 4, y);
        y += 28;
      });

      // Totales
      y += 10;
      const filas: Array<[string, string, boolean?]> = [
        ['Subtotal', usd(pedido.subtotal)],
        ['Descuento', `- ${usd(pedido.descuentoAplicado)}`],
        ['IVA 15 %', usd(pedido.iva)],
        ['TOTAL', usd(pedido.total), true],
        ['Anticipo mínimo (50 %)', usd(pedido.anticipoMinimo)],
      ];
      for (const [k, v, fuerte] of filas) {
        doc.font(fuerte ? 'Helvetica-Bold' : 'Helvetica').fontSize(fuerte ? 12 : 10);
        doc.text(k, 330, y, { width: 120 });
        doc.text(v, 450, y, { width: 95, align: 'right' });
        y += fuerte ? 20 : 16;
      }

      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(CAFE)
        .text(
          'El pedido se aprueba al registrar un anticipo de al menos el 50 % del total antes de la fecha de vencimiento. ' +
            'El diseño y su tamaño no modifican el precio. Precios en dólares de los Estados Unidos, IVA incluido.',
          48,
          y + 30,
          { width: doc.page.width - 96 },
        );
      doc.end();
    });
  }
}
