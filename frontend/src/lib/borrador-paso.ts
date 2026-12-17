export type PasoBorrador = 'diseno' | 'vista-previa' | 'cotizacion';

const PASOS_VALIDOS: PasoBorrador[] = ['diseno', 'vista-previa', 'cotizacion'];

const ETIQUETAS: Record<PasoBorrador, string> = {
  diseno: 'Diseño',
  'vista-previa': 'Vista previa 2D',
  cotizacion: 'Cotización',
};

export function guardarPasoBorrador(idPedido: string, paso: PasoBorrador): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(`cotizatex:paso:${idPedido}`, paso);
    }
  } catch {
  }
}

export function leerPasoBorrador(idPedido: string): PasoBorrador {
  try {
    if (typeof window !== 'undefined') {
      const guardado = window.localStorage.getItem(`cotizatex:paso:${idPedido}`);
      if (guardado && PASOS_VALIDOS.includes(guardado as PasoBorrador)) {
        return guardado as PasoBorrador;
      }
    }
  } catch {
  }
  return 'diseno';
}

export function limpiarPasoBorrador(idPedido: string): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(`cotizatex:paso:${idPedido}`);
    }
  } catch {
  }
}

export function etiquetaPasoBorrador(paso: PasoBorrador): string {
  return ETIQUETAS[paso];
}
