import { Catalogo, EscalaDescuento, Prenda, ZonaImpresion } from '../../src/domain/catalogo';
import { calcularCotizacion, LineaSolicitada } from '../../src/domain/calculadora-cotizacion';
import { dinero } from '../../src/domain/dinero';
import { Pedido } from '../../src/domain/pedido';

export const CUELLO_REDONDO: Prenda = {
  idPrenda: 1,
  nombrePrenda: 'Camiseta cuello redondo',
  precioBase: dinero('6.50'),
  estado: true,
};
export const DEPORTIVA: Prenda = {
  idPrenda: 2,
  nombrePrenda: 'Camiseta deportiva',
  precioBase: dinero('7.80'),
  estado: true,
};
export const POLO: Prenda = { idPrenda: 3, nombrePrenda: 'Camiseta polo', precioBase: dinero('9.20'), estado: true };

export const FRENTE: ZonaImpresion = { idZona: 1, nombreZona: 'Frente', recargoPrecio: dinero('0.00'), estado: true };
export const ESPALDA: ZonaImpresion = { idZona: 2, nombreZona: 'Espalda', recargoPrecio: dinero('1.50'), estado: true };
export const MANGA: ZonaImpresion = { idZona: 3, nombreZona: 'Manga', recargoPrecio: dinero('1.00'), estado: true };

export const ESCALA_BASE: EscalaDescuento = {
  idEscala: 1,
  cantidadMinima: 1,
  cantidadMaxima: 19,
  porcentaje: dinero('0'),
  estado: true,
};
export const ESCALA_MAYOR: EscalaDescuento = {
  idEscala: 2,
  cantidadMinima: 20,
  cantidadMaxima: 9999,
  porcentaje: dinero('5'),
  estado: true,
};

export function catalogoSemilla(): Catalogo {
  return {
    prendas: [CUELLO_REDONDO, DEPORTIVA, POLO],
    zonas: [FRENTE, ESPALDA, MANGA],
    escalas: [ESCALA_BASE, ESCALA_MAYOR],
  };
}

/** Caso obligatorio: 25 camisetas cuello redondo con frente y espalda. */
export function lineasCasoObligatorio(): LineaSolicitada[] {
  return [
    { idPrenda: 1, color: 'Blanco', talla: 'M', cantidad: 15, zonas: [1, 2] },
    { idPrenda: 1, color: 'Blanco', talla: 'L', cantidad: 10, zonas: [1, 2] },
  ];
}

export const CLIENTE_ID = '11111111-1111-4111-8111-111111111111';
export const OTRO_CLIENTE_ID = '22222222-2222-4222-8222-222222222222';
export const FECHA_BASE = new Date('2026-12-01T15:00:00.000Z');

export function diasDespues(fecha: Date, dias: number): Date {
  return new Date(fecha.getTime() + dias * 24 * 60 * 60 * 1000);
}

export function pedidoCasoObligatorio(): Pedido {
  return Pedido.crear(CLIENTE_ID, calcularCotizacion(lineasCasoObligatorio(), catalogoSemilla()), FECHA_BASE);
}

/** Lleva un pedido nuevo hasta «Enviada» en FECHA_BASE. */
export function pedidoEnviado(): Pedido {
  const p = pedidoCasoObligatorio();
  p.solicitarRevision();
  p.enviar(FECHA_BASE);
  return p;
}

export function pedidoAceptado(): Pedido {
  const p = pedidoEnviado();
  p.aceptar(diasDespues(FECHA_BASE, 1));
  return p;
}

export function pedidoAprobado(): Pedido {
  const p = pedidoAceptado();
  p.registrarPago('ANTICIPO', dinero('109.25'), 'TRANSFERENCIA', diasDespues(FECHA_BASE, 2));
  return p;
}
