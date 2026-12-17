import { EscalaDescuento, Prenda, ZonaImpresion } from '../../domain/catalogo';
import { Dinero } from '../../domain/dinero';
import { NombreEstado } from '../../domain/estado-pedido';
import { Pago, Pedido } from '../../domain/pedido';

export const ROLES = { CLIENTE: 'CLIENTE', ADMIN: 'ADMIN', PRODUCCION: 'PRODUCCION' } as const;
export type Rol = (typeof ROLES)[keyof typeof ROLES];

export interface UsuarioActual {
  id: string;
  email: string;
  roles: string[];
  token?: string;
}

export interface FiltroPedidos {
  idCliente?: string;
  estados?: NombreEstado[];
  desde?: Date;
  hasta?: Date;
  hastaExclusivo?: Date;
}

export interface PedidoRepositorio {
  crear(pedido: Pedido): Promise<Pedido>;
  guardar(
    pedido: Pedido,
    opciones?: { reemplazarDetalles?: boolean; pagoNuevo?: Pago; pagoActualizado?: Pago },
  ): Promise<Pedido>;
  obtenerPorId(idPedido: string): Promise<Pedido | null>;
  listar(filtro: FiltroPedidos): Promise<Pedido[]>;
}

export interface ConfiguracionPago {
  banco: string;
  titular: string;
  numeroCuenta: string;
  tipoCuenta: string;
  urlBaseQr: string | null;
}

export interface ConfiguracionPagoRepositorio {
  obtener(): Promise<ConfiguracionPago>;
  guardar(datos: ConfiguracionPago): Promise<ConfiguracionPago>;
}

export interface DatosPrenda {
  nombrePrenda: string;
  precioBase: Dinero;
  estado: boolean;
}
export interface DatosZona {
  nombreZona: string;
  recargoPrecio: Dinero;
  estado: boolean;
}
export interface DatosEscala {
  cantidadMinima: number;
  cantidadMaxima: number;
  porcentaje: Dinero;
  estado: boolean;
}

export interface CatalogoRepositorio {
  listarPrendas(soloActivas: boolean): Promise<Prenda[]>;
  listarZonas(soloActivas: boolean): Promise<ZonaImpresion[]>;
  listarEscalas(soloActivas: boolean): Promise<EscalaDescuento[]>;
  obtenerPrenda(id: number): Promise<Prenda | null>;
  obtenerZona(id: number): Promise<ZonaImpresion | null>;
  obtenerEscala(id: number): Promise<EscalaDescuento | null>;
  crearPrenda(datos: DatosPrenda): Promise<Prenda>;
  actualizarPrenda(id: number, datos: Partial<DatosPrenda>): Promise<Prenda>;
  crearZona(datos: DatosZona): Promise<ZonaImpresion>;
  actualizarZona(id: number, datos: Partial<DatosZona>): Promise<ZonaImpresion>;
  crearEscala(datos: DatosEscala): Promise<EscalaDescuento>;
  actualizarEscala(id: number, datos: Partial<DatosEscala>): Promise<EscalaDescuento>;
  eliminarPrenda(id: number): Promise<void>;
  eliminarZona(id: number): Promise<void>;
  eliminarEscala(id: number): Promise<void>;
  prendaEnUso(id: number): Promise<boolean>;
  zonaEnUso(id: number): Promise<boolean>;
  existeNombrePrenda(nombre: string, excluirId?: number): Promise<boolean>;
  existeNombreZona(nombre: string, excluirId?: number): Promise<boolean>;
}

export interface VerificadorDisenos {
  tieneDisenos(idPedido: string, token: string): Promise<boolean>;
}

export interface Notificador {
  cotizacionEnviada(pedido: Pedido, pdf: Buffer): Promise<void>;
  cotizacionVencida(pedido: Pedido): Promise<void>;
  pedidoListo(pedido: Pedido): Promise<void>;
}

export interface GeneradorPdf {
  cotizacion(pedido: Pedido): Promise<Buffer>;
}

export interface Reloj {
  ahora(): Date;
}

export interface EventoAuditoria {
  accion: string;
  idUsuario: string | null;
  rol: string;
  recurso: string;
  idRecurso?: string | null;
  detalle?: Record<string, unknown> | null;
}

export interface RegistroAuditoria extends EventoAuditoria {
  idAuditoria: number;
  fecha: Date;
}

export interface FiltroAuditoria {
  accion?: string;
  idRecurso?: string;
  limite: number;
}

export interface Bitacora {
  registrar(evento: EventoAuditoria): Promise<void>;
  registrarLote(eventos: EventoAuditoria[]): Promise<void>;
  listar(filtro: FiltroAuditoria): Promise<RegistroAuditoria[]>;
}

export const TOKENS = {
  PedidoRepositorio: Symbol('PedidoRepositorio'),
  CatalogoRepositorio: Symbol('CatalogoRepositorio'),
  Notificador: Symbol('Notificador'),
  GeneradorPdf: Symbol('GeneradorPdf'),
  Reloj: Symbol('Reloj'),
  Bitacora: Symbol('Bitacora'),
  VerificadorDisenos: Symbol('VerificadorDisenos'),
  ConfiguracionPagoRepositorio: Symbol('ConfiguracionPagoRepositorio'),
} as const;
