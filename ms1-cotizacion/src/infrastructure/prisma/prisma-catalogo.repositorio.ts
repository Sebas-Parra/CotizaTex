import { Injectable } from '@nestjs/common';
import { EscalaDescuento as EscalaDb, Prenda as PrendaDb, ZonaImpresion as ZonaDb } from '@prisma/client';
import { CatalogoRepositorio, DatosEscala, DatosPrenda, DatosZona } from '../../application/ports';
import { EscalaDescuento, Prenda, ZonaImpresion } from '../../domain/catalogo';
import { dinero, Dinero } from '../../domain/dinero';
import { PrismaService } from './prisma.service';

const prenda = (p: PrendaDb): Prenda => ({ ...p, precioBase: dinero(p.precioBase.toString()) });
const zona = (z: ZonaDb): ZonaImpresion => ({ ...z, recargoPrecio: dinero(z.recargoPrecio.toString()) });
const escala = (e: EscalaDb): EscalaDescuento => ({ ...e, porcentaje: dinero(e.porcentaje.toString()) });

/** Convierte los Decimal del dominio en string para Prisma, manteniendo el resto. */
function aDb<T extends object>(datos: T): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(datos)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, typeof v === 'object' && v !== null && 'toFixed' in v ? (v as Dinero).toFixed(2) : v]),
  );
}

@Injectable()
export class PrismaCatalogoRepositorio implements CatalogoRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async listarPrendas(soloActivas: boolean): Promise<Prenda[]> {
    const r = await this.prisma.prenda.findMany({
      where: soloActivas ? { estado: true } : {},
      orderBy: { idPrenda: 'asc' },
    });
    return r.map(prenda);
  }
  async listarZonas(soloActivas: boolean): Promise<ZonaImpresion[]> {
    const r = await this.prisma.zonaImpresion.findMany({
      where: soloActivas ? { estado: true } : {},
      orderBy: { idZona: 'asc' },
    });
    return r.map(zona);
  }
  async listarEscalas(soloActivas: boolean): Promise<EscalaDescuento[]> {
    const r = await this.prisma.escalaDescuento.findMany({
      where: soloActivas ? { estado: true } : {},
      orderBy: { cantidadMinima: 'asc' },
    });
    return r.map(escala);
  }
  async obtenerPrenda(id: number) {
    const r = await this.prisma.prenda.findUnique({ where: { idPrenda: id } });
    return r ? prenda(r) : null;
  }
  async obtenerZona(id: number) {
    const r = await this.prisma.zonaImpresion.findUnique({ where: { idZona: id } });
    return r ? zona(r) : null;
  }
  async obtenerEscala(id: number) {
    const r = await this.prisma.escalaDescuento.findUnique({ where: { idEscala: id } });
    return r ? escala(r) : null;
  }
  async crearPrenda(d: DatosPrenda) {
    return prenda(await this.prisma.prenda.create({ data: aDb(d) as never }));
  }
  async actualizarPrenda(id: number, d: Partial<DatosPrenda>) {
    return prenda(await this.prisma.prenda.update({ where: { idPrenda: id }, data: aDb(d) }));
  }
  async crearZona(d: DatosZona) {
    return zona(await this.prisma.zonaImpresion.create({ data: aDb(d) as never }));
  }
  async actualizarZona(id: number, d: Partial<DatosZona>) {
    return zona(await this.prisma.zonaImpresion.update({ where: { idZona: id }, data: aDb(d) }));
  }
  async crearEscala(d: DatosEscala) {
    return escala(await this.prisma.escalaDescuento.create({ data: aDb(d) as never }));
  }
  async actualizarEscala(id: number, d: Partial<DatosEscala>) {
    return escala(await this.prisma.escalaDescuento.update({ where: { idEscala: id }, data: aDb(d) }));
  }
  async existeNombrePrenda(nombre: string, excluirId?: number) {
    const n = await this.prisma.prenda.count({
      where: {
        nombrePrenda: { equals: nombre, mode: 'insensitive' },
        ...(excluirId ? { NOT: { idPrenda: excluirId } } : {}),
      },
    });
    return n > 0;
  }
  async existeNombreZona(nombre: string, excluirId?: number) {
    const n = await this.prisma.zonaImpresion.count({
      where: {
        nombreZona: { equals: nombre, mode: 'insensitive' },
        ...(excluirId ? { NOT: { idZona: excluirId } } : {}),
      },
    });
    return n > 0;
  }
}
