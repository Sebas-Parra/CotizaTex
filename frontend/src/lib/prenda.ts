/** Geometría de la vista previa 2D: la camiseta mide ~50 cm de ancho (280 unidades SVG). */
export const UNIDADES_POR_CM = 5.6;

export type Vista = 'Frente' | 'Espalda' | 'Manga';

export interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Áreas de impresión en unidades SVG por zona (Frente/Espalda 30×40 cm, Manga ≈ 11×11 cm). */
export const AREAS: Record<Vista, Area> = {
  Frente: { x: 166, y: 120, w: 168, h: 224 },
  Espalda: { x: 166, y: 110, w: 168, h: 224 },
  Manga: { x: 22, y: 112, w: 62, h: 62 },
};

export function anchoMaximoZonaCm(vista: Vista): number {
  return Math.min(30, Math.floor((AREAS[vista].w / UNIDADES_POR_CM) * 10) / 10);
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
