import {
  CatalogoRepositorio,
  ConfiguracionPago,
  ConfiguracionPagoRepositorio,
  DatosEscala,
  DatosPrenda,
  DatosZona,
  FiltroPedidos,
  GeneradorPdf,
  Notificador,
  PedidoRepositorio,
  Reloj,
  UsuarioActual,
} from '../../src/application/ports';
import { Catalogo, EscalaDescuento, Prenda, ZonaImpresion } from '../../src/domain/catalogo';
import { Pago, Pedido } from '../../src/domain/pedido';
import { CLIENTE_ID, FECHA_BASE, catalogoSemilla } from './fabricas';

export class PedidoRepositorioEnMemoria implements PedidoRepositorio {
  readonly datos = new Map<string, Pedido>();
  private secuencia = 0;
  private secuenciaPago = 0;

  async crear(pedido: Pedido): Promise<Pedido> {
    const id = `00000000-0000-4000-8000-${String(++this.secuencia).padStart(12, '0')}`;
    const guardado = Pedido.reconstruir({ ...pedido.toProps(), idPedido: id });
    this.datos.set(id, guardado);
    return guardado;
  }

  async guardar(pedido: Pedido, opciones?: { pagoNuevo?: Pago }): Promise<Pedido> {
    if (opciones?.pagoNuevo && !opciones.pagoNuevo.idPago) {
      const idPago = `11111111-1111-4111-8111-${String(++this.secuenciaPago).padStart(12, '0')}`;
      const props = pedido.toProps();
      const pagos = props.pagos.map((p, idx) => (idx === props.pagos.length - 1 && !p.idPago ? { ...p, idPago } : p));
      const guardado = Pedido.reconstruir({ ...props, pagos });
      this.datos.set(guardado.idPedido as string, guardado);
      return guardado;
    }
    this.datos.set(pedido.idPedido as string, pedido);
    return pedido;
  }

  async obtenerPorId(id: string): Promise<Pedido | null> {
    const p = this.datos.get(id);
    return p ? Pedido.reconstruir(p.toProps()) : null;
  }

  async listar(filtro: FiltroPedidos): Promise<Pedido[]> {
    return [...this.datos.values()].filter(
      (p) =>
        (!filtro.idCliente || p.idCliente === filtro.idCliente) &&
        (!filtro.estados?.length || filtro.estados.includes(p.estado)) &&
        (!filtro.desde || p.fechaCreacion >= filtro.desde) &&
        (!filtro.hastaExclusivo || p.fechaCreacion < filtro.hastaExclusivo) &&
        (!filtro.hasta || p.fechaCreacion <= filtro.hasta),
    );
  }
}

export class CatalogoRepositorioEnMemoria implements CatalogoRepositorio {
  constructor(private readonly cat: Catalogo = catalogoSemilla()) {
    this.cat = { prendas: [...cat.prendas], zonas: [...cat.zonas], escalas: [...cat.escalas] };
  }
  async listarPrendas(a: boolean): Promise<Prenda[]> {
    return this.cat.prendas.filter((p) => !a || p.estado);
  }
  async listarZonas(a: boolean): Promise<ZonaImpresion[]> {
    return this.cat.zonas.filter((z) => !a || z.estado);
  }
  async listarEscalas(a: boolean): Promise<EscalaDescuento[]> {
    return this.cat.escalas.filter((e) => !a || e.estado);
  }
  async obtenerPrenda(id: number) {
    return this.cat.prendas.find((p) => p.idPrenda === id) ?? null;
  }
  async obtenerZona(id: number) {
    return this.cat.zonas.find((z) => z.idZona === id) ?? null;
  }
  async obtenerEscala(id: number) {
    return this.cat.escalas.find((e) => e.idEscala === id) ?? null;
  }
  async crearPrenda(d: DatosPrenda) {
    const p = { idPrenda: this.cat.prendas.length + 1, ...d };
    this.cat.prendas.push(p);
    return p;
  }
  async actualizarPrenda(id: number, d: Partial<DatosPrenda>) {
    const i = this.cat.prendas.findIndex((p) => p.idPrenda === id);
    this.cat.prendas[i] = { ...this.cat.prendas[i], ...d };
    return this.cat.prendas[i];
  }
  async crearZona(d: DatosZona) {
    const z = { idZona: this.cat.zonas.length + 1, ...d };
    this.cat.zonas.push(z);
    return z;
  }
  async actualizarZona(id: number, d: Partial<DatosZona>) {
    const i = this.cat.zonas.findIndex((z) => z.idZona === id);
    this.cat.zonas[i] = { ...this.cat.zonas[i], ...d };
    return this.cat.zonas[i];
  }
  async crearEscala(d: DatosEscala) {
    const e = { idEscala: this.cat.escalas.length + 1, ...d };
    this.cat.escalas.push(e);
    return e;
  }
  async actualizarEscala(id: number, d: Partial<DatosEscala>) {
    const i = this.cat.escalas.findIndex((e) => e.idEscala === id);
    this.cat.escalas[i] = { ...this.cat.escalas[i], ...d };
    return this.cat.escalas[i];
  }
  async prendaEnUso() {
    return false;
  }
  async zonaEnUso() {
    return false;
  }
  async eliminarPrenda(id: number) {
    this.cat.prendas = this.cat.prendas.filter((p) => p.idPrenda !== id);
  }
  async eliminarZona(id: number) {
    this.cat.zonas = this.cat.zonas.filter((z) => z.idZona !== id);
  }
  async eliminarEscala(id: number) {
    this.cat.escalas = this.cat.escalas.filter((e) => e.idEscala !== id);
  }
  async existeNombrePrenda(n: string, ex?: number) {
    return this.cat.prendas.some((p) => p.nombrePrenda.toLowerCase() === n.toLowerCase() && p.idPrenda !== ex);
  }
  async existeNombreZona(n: string, ex?: number) {
    return this.cat.zonas.some((z) => z.nombreZona.toLowerCase() === n.toLowerCase() && z.idZona !== ex);
  }
}

export class ConfiguracionPagoRepositorioEnMemoria implements ConfiguracionPagoRepositorio {
  private datos: ConfiguracionPago = {
    banco: 'Deuna · Banco Pichincha',
    titular: 'CotizaTex Ecuador',
    numeroCuenta: '0999999999',
    tipoCuenta: 'Cuenta Deuna / Ahorros',
    urlBaseQr: null,
  };

  async obtener(): Promise<ConfiguracionPago> {
    return { ...this.datos };
  }

  async guardar(datos: ConfiguracionPago): Promise<ConfiguracionPago> {
    this.datos = { ...datos };
    return { ...this.datos };
  }
}

export class RelojFijo implements Reloj {
  constructor(public actual: Date = FECHA_BASE) {}
  ahora(): Date {
    return this.actual;
  }
}

export function notificadorSimulado(): jest.Mocked<Notificador> {
  return {
    cotizacionEnviada: jest.fn().mockResolvedValue(undefined),
    cotizacionVencida: jest.fn().mockResolvedValue(undefined),
    pedidoListo: jest.fn().mockResolvedValue(undefined),
  };
}

export function pdfSimulado(): jest.Mocked<GeneradorPdf> {
  return { cotizacion: jest.fn().mockResolvedValue(Buffer.from('%PDF-1.4 simulado')) };
}

export const CLIENTE: UsuarioActual = { id: CLIENTE_ID, email: 'cliente@cotizatex.local', roles: ['CLIENTE'] };
export const OTRO_CLIENTE: UsuarioActual = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'otro@correo.com',
  roles: ['CLIENTE'],
};
export const ADMIN: UsuarioActual = {
  id: '33333333-3333-4333-8333-333333333333',
  email: 'admin@cotizatex.local',
  roles: ['ADMIN'],
};
export const PRODUCCION: UsuarioActual = {
  id: '44444444-4444-4444-8444-444444444444',
  email: 'produccion@cotizatex.local',
  roles: ['PRODUCCION'],
};
