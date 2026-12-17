export type Rol = 'CLIENTE' | 'ADMIN' | 'PRODUCCION';

export interface UsuarioSesion {
  id: string;
  email: string;
  nombre: string;
  roles: Rol[];
  exp: number;
}

export type EstadoPedido =
  | 'Borrador'
  | 'Por revisar'
  | 'Enviada'
  | 'Aceptada'
  | 'Rechazada'
  | 'Vencida'
  | 'Aprobado'
  | 'En producción'
  | 'Listo'
  | 'Entregado';

export interface Prenda { idPrenda: number; nombrePrenda: string; precioBase: number; estado: boolean; enUso?: boolean }
export interface Zona { idZona: number; nombreZona: string; recargoPrecio: number; estado: boolean; enUso?: boolean }
export interface Escala { idEscala: number; cantidadMinima: number; cantidadMaxima: number; porcentaje: number; estado: boolean; enUso?: boolean }
export interface Catalogo { prendas: Prenda[]; zonas: Zona[]; escalas: Escala[] }

export interface LineaPedido { idPrenda: number; color: string; talla: string; cantidad: number; zonas: number[] }

export interface Cotizacion {
  cantidadTotal: number;
  subtotal: number;
  porcentajeDescuento: number;
  descuento: number;
  iva: number;
  total: number;
  anticipoMinimo: number;
  lineas: Array<LineaPedido & { nombrePrenda: string; precioUnitario: number; subtotalLinea: number }>;
}

export interface Detalle {
  idDetalle: string;
  idPrenda: number;
  nombrePrenda: string;
  color: string;
  talla: string;
  cantidad: number;
  precioUnitario: number;
  subtotalLinea: number;
  zonas: Array<{ idZona: number; nombreZona: string }>;
}

export type EstadoPago = 'PENDIENTE' | 'VERIFICADO' | 'RECHAZADO';

export interface Pago {
  idPago: string;
  tipo: 'ANTICIPO' | 'SALDO';
  monto: number;
  medio: 'TRANSFERENCIA' | 'EFECTIVO';
  estado?: EstadoPago;
  referencia?: string | null;
  fecha: string;
}

export interface ConfiguracionPago {
  banco: string;
  titular: string;
  numeroCuenta: string;
  tipoCuenta: string;
  urlBaseQr: string | null;
}

export interface Pedido {
  idPedido: string;
  idCliente: string;
  estado: EstadoPedido;
  transicionesPermitidas: EstadoPedido[];
  fechaCreacion: string;
  fechaEnvio: string | null;
  fechaVencimiento: string | null;
  cantidadTotal: number;
  subtotal: number;
  descuentoAplicado: number;
  iva: number;
  total: number;
  anticipoMinimo: number;
  anticipoPagado: number;
  anticipoPendienteVerificacion?: number;
  saldoPagado: number;
  saldoPendiente: number;
  saldoPendienteVerificacion?: number;
  montoEnVerificacion?: number;
  detalles: Detalle[];
  pagos: Pago[];
}

export interface Diseno {
  id_diseno: string;
  id_pedido: string;
  id_detalle: string;
  id_zona: number;
  origen_diseno: 'SUBIDO' | 'IA';
  url: string;
  resolucion_dpi: number;
  ancho_px: number;
  alto_px: number;
  coordenada_x: number | null;
  coordenada_y: number | null;
  ancho_impresion_cm: number;
  ancho_max_cm: number;
  rotacion_grados?: number;
  fondo_removido: boolean;
  calidad: 'RECHAZADA' | 'ADVERTENCIA' | 'OPTIMA';
  advertencia: string | null;
}

export interface Generacion {
  id_generacion: string;
  prompt_texto: string;
  estado_api: 'PENDIENTE' | 'COMPLETADA' | 'FALLIDA';
  fecha_generacion: string;
  url_resultado: string | null;
}

export interface Cupo { limite: number; usados: number; restantes: number; generaciones: Generacion[] }

export interface ImagenGaleria {
  id_imagen: string;
  id_pedido: string;
  origen: 'SUBIDO' | 'IA';
  etiqueta: string;
  url: string;
  ancho_px: number;
  alto_px: number;
  fondo_removido: boolean;
  fecha_carga: string;
}

export interface UsuarioCuenta {
  idUsuario: string;
  nombreUsuario: string;
  correo: string;
  nombres: string;
  apellidos: string;
  cedulaIdentidad: string;
  telefono: string | null;
  estadoActivo: boolean;
  correoVerificado: boolean;
  roles: Rol[];
}
