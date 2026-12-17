import { Injectable } from '@nestjs/common';
import { ConfiguracionPago, ConfiguracionPagoRepositorio } from '../../application/ports';
import { PrismaService } from './prisma.service';

const DEFECTO: ConfiguracionPago = {
  banco: 'Deuna · Banco Pichincha',
  titular: 'CotizaTex Ecuador',
  numeroCuenta: '0999999999',
  tipoCuenta: 'Cuenta Deuna / Ahorros',
  urlBaseQr: null,
};

@Injectable()
export class PrismaConfiguracionPagoRepositorio implements ConfiguracionPagoRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async obtener(): Promise<ConfiguracionPago> {
    const fila = await this.prisma.configuracionPago.findUnique({ where: { id: 1 } });
    if (!fila) {
      const creada = await this.prisma.configuracionPago.upsert({
        where: { id: 1 },
        create: { id: 1, ...DEFECTO },
        update: {},
      });
      return {
        banco: creada.banco,
        titular: creada.titular,
        numeroCuenta: creada.numeroCuenta,
        tipoCuenta: creada.tipoCuenta,
        urlBaseQr: creada.urlBaseQr,
      };
    }
    return {
      banco: fila.banco,
      titular: fila.titular,
      numeroCuenta: fila.numeroCuenta,
      tipoCuenta: fila.tipoCuenta,
      urlBaseQr: fila.urlBaseQr,
    };
  }

  async guardar(datos: ConfiguracionPago): Promise<ConfiguracionPago> {
    const guardada = await this.prisma.configuracionPago.upsert({
      where: { id: 1 },
      create: { id: 1, ...datos },
      update: datos,
    });
    return {
      banco: guardada.banco,
      titular: guardada.titular,
      numeroCuenta: guardada.numeroCuenta,
      tipoCuenta: guardada.tipoCuenta,
      urlBaseQr: guardada.urlBaseQr,
    };
  }
}
