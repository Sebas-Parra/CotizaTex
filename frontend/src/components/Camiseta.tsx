'use client';

import { PointerEvent, useRef } from 'react';
import { AREAS, UNIDADES_POR_CM, Vista } from '@/lib/prenda';

const SILUETA = {
  Frente: 'M180 40 C200 78 300 78 320 40 L420 70 L495 170 L430 215 L390 175 L390 540 L110 540 L110 175 L70 215 L5 170 L80 70 Z',
  Espalda: 'M180 40 C200 56 300 56 320 40 L420 70 L495 170 L430 215 L390 175 L390 540 L110 540 L110 175 L70 215 L5 170 L80 70 Z',
};

export interface DisenoEnPrenda {
  src: string;
  anchoCm: number;
  proporcion: number; // alto / ancho
  x: number; // % del área (centro)
  y: number;
}

interface Props {
  vista: Vista;
  color: string;
  diseno?: DisenoEnPrenda | null;
  editable?: boolean;
  onMover?: (x: number, y: number) => void;
  className?: string;
}

/** Limita el centro del diseño para que quede dentro del área de impresión. */
function limitar(pct: number, tamano: number, total: number): number {
  if (tamano >= total) return 50;
  const min = ((tamano / 2) / total) * 100;
  return Math.min(100 - min, Math.max(min, pct));
}

/** RF-03: vista previa 2D de la camiseta con el diseño arrastrable dentro del área. */
export function Camiseta({ vista, color, diseno, editable = false, onMover, className }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const arrastrando = useRef(false);
  const area = AREAS[vista];
  const oscuro = ['#1F1B1A', '#1E3A5F', '#166534', '#B91C1C'].includes(color.toUpperCase());

  const w = diseno ? diseno.anchoCm * UNIDADES_POR_CM : 0;
  const h = diseno ? w * diseno.proporcion : 0;
  const cx = diseno ? area.x + (limitar(diseno.x, w, area.w) / 100) * area.w : 0;
  const cy = diseno ? area.y + (limitar(diseno.y, h, area.h) / 100) * area.h : 0;

  function mover(e: PointerEvent<SVGElement>) {
    if (!arrastrando.current || !svg.current || !diseno || !onMover) return;
    const ctm = svg.current.getScreenCTM();
    if (!ctm) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    const x = limitar(((p.x - area.x) / area.w) * 100, w, area.w);
    const y = limitar(((p.y - area.y) / area.h) * 100, h, area.h);
    onMover(Math.round(x * 100) / 100, Math.round(y * 100) / 100);
  }

  return (
    <svg
      ref={svg}
      viewBox="0 0 500 560"
      className={`touch-none select-none ${className ?? ''}`}
      role="img"
      aria-label={`Vista previa: ${vista.toLowerCase()} de la camiseta`}
      onPointerMove={mover}
      onPointerUp={() => (arrastrando.current = false)}
      onPointerLeave={() => (arrastrando.current = false)}
    >
      <defs>
        <clipPath id={`area-${vista}`}>
          <rect {...{ x: area.x, y: area.y, width: area.w, height: area.h }} />
        </clipPath>
      </defs>
      <path d={vista === 'Espalda' ? SILUETA.Espalda : SILUETA.Frente} fill={color} stroke="#9D795F" strokeWidth="3" strokeLinejoin="round" />
      {vista === 'Frente' && <path d="M180 40 C200 78 300 78 320 40" fill="none" stroke="#9D795F" strokeWidth="6" opacity=".35" />}
      {vista === 'Manga' && <path d="M5 170 L80 70 L110 175 L70 215 Z" fill="#DEBB96" opacity=".18" />}
      <rect
        x={area.x}
        y={area.y}
        width={area.w}
        height={area.h}
        fill="none"
        stroke={oscuro ? '#EEE6E3' : '#9D795F'}
        strokeDasharray="6 5"
        strokeWidth="1.5"
        opacity=".8"
      />
      {diseno && (
        <g clipPath={`url(#area-${vista})`}>
          <image
            href={diseno.src}
            x={cx - w / 2}
            y={cy - h / 2}
            width={w}
            height={h}
            preserveAspectRatio="xMidYMid meet"
            style={{ cursor: editable ? 'grab' : 'default' }}
            onPointerDown={(e) => {
              if (!editable) return;
              arrastrando.current = true;
              (e.target as Element).setPointerCapture(e.pointerId);
            }}
          />
          {editable && <rect x={cx - w / 2} y={cy - h / 2} width={w} height={h} fill="none" stroke="#271A16" strokeWidth="1" strokeDasharray="3 3" pointerEvents="none" />}
        </g>
      )}
      <text x="250" y="555" textAnchor="middle" fontSize="14" fill="#9D795F">
        {vista} · área {Math.round(area.w / UNIDADES_POR_CM)}×{Math.round(area.h / UNIDADES_POR_CM)} cm
      </text>
    </svg>
  );
}
