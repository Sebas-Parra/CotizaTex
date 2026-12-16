import { EscalaDescuento, Prenda, ZonaImpresion } from '../../domain/catalogo';
import { Dinero } from '../../domain/dinero';
import { NombreEstado } from '../../domain/estado-pedido';
import { Pago, Pedido } from '../../domain/pedido';

export const ROLES = { CLIENTE: 'CLIENTE', ADMIN: 'ADMIN', PRODUCCION: 'PRODUCCION' } as const;
export type Rol = (typeof ROLES)[keyof typeof ROLES];

/** Usuario autenticado según los claims del JWT emitido por MS2. */
export interface UsuarioActual {
  id: string;
  email: string;
  roles: string[];
  /** JWT original, para reenviarlo a otro microservicio en nombre del usuario. */
  token?: string;
}

export interface FiltroPedidos {
  idCliente?: string;
  estados?: NombreEstado[];
  desde?: Date;
  hasta?: Date;
}

export interface PedidoRepositorio {
  crear(pedido: Pedido): Promise<Pedido>;
  /** Persiste el estado del agregado. Si se indica, reemplaza detalles y/o agrega el pago nuevo. */
  guardar(pedido: Pedido, opciones?: { reemplazarDetalles?: boolean; pagoNuevo?: Pago }): Promise<Pedido>;
  obtenerPorId(idPedido: string): Promise<Pedido | null>;
  listar(filtro: FiltroPedidos): Promise<Pedido[]>;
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
  existeNombrePrenda(nombre: string, excluirId?: number): Promise<boolean>;
  existeNombreZona(nombre: string, excluirId?: number): Promise<boolean>;
}

/**
 * Diagrama de estados (Borrador → Por revisar): el pedido debe tener un Diseño_Prenda validado.
 * Lo consulta en MS3 con el token del usuario; lanza ServicioNoDisponibleError si MS3 no responde.
 */
export interface VerificadorDisenos {
  tieneDisenos(idPedido: string, token: string): Promise<boolean>;
}

/** Correos al cliente (RF-06, RF-10). Las implementaciones no deben lanzar errores. */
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

/** Política de seguridad n.º 9: acciones sensibles con fecha, hora y usuario responsable. */
export interface EventoAuditoria {
  accion: string;
  /** null cuando la acción la ejecuta el sistema (tarea programada). */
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
  /** No debe lanzar errores: un fallo de auditoría no deshace la acción del usuario. */
  registrar(evento: EventoAuditoria): Promise<void>;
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
} as const;
