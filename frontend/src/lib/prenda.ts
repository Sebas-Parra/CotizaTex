export const UNIDADES_POR_CM = 5.6;

export type Vista = 'Frente' | 'Espalda' | 'Manga';

export interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const AREAS: Record<Vista, Area> = {
  Frente: { x: 162, y: 122, w: 176, h: 230 },
  Espalda: { x: 162, y: 108, w: 176, h: 230 },
  Manga: { x: 173, y: 168, w: 154, h: 154 },
};

export const ANCHO_REAL_CM: Record<Vista, number> = {
  Frente: 30,
  Espalda: 30,
  Manga: 11,
};

export function anchoMaximoZonaCm(vista: Vista): number {
  return ANCHO_REAL_CM[vista];
}

export function vistaDeZona(nombreZona: string): Vista {
  const n = nombreZona.toLowerCase();
  if (n.includes('espalda')) return 'Espalda';
  if (n.includes('manga')) return 'Manga';
  return 'Frente';
}

export const COLORES: Array<{ nombre: string; hex: string }> = [
  { nombre: 'Blanco', hex: '#FFFFFF' },
  { nombre: 'Negro', hex: '#1F1B1A' },
  { nombre: 'Gris', hex: '#9CA3AF' },
  { nombre: 'Beige', hex: '#E8CEB7' },
  { nombre: 'Café', hex: '#9D795F' },
  { nombre: 'Azul marino', hex: '#1E3A5F' },
  { nombre: 'Rojo', hex: '#B91C1C' },
  { nombre: 'Verde', hex: '#166534' },
];

export const hexDeColor = (nombre: string) => COLORES.find((c) => c.nombre === nombre)?.hex ?? '#FFFFFF';

export const TALLAS = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;
