'use client';

import { PointerEvent, useId, useRef, useState } from 'react';
import { ANCHO_REAL_CM, AREAS, UNIDADES_POR_CM, Vista } from '@/lib/prenda';

const SILUETA_CUERPO =
  'M176 42 C196 80 304 80 324 42 L416 74 L490 172 L426 216 L388 178 L388 532 C388 538 384 542 378 542 L122 542 C116 542 112 538 112 532 L112 178 L74 216 L10 172 L84 74 Z';

const SILUETA_MANGA =
  'M192 52 C226 40 274 40 308 52 L348 82 L374 342 C376 350 370 356 362 356 L362 526 C362 534 356 540 348 540 L152 540 C144 540 138 534 138 526 L138 356 C130 356 124 350 126 342 L152 82 Z';

export interface DisenoEnPrenda {
  src: string;
  anchoCm: number;
  proporcion: number;
  x: number;
  y: number;
  rotacion?: number;
}

interface Props {
  vista: Vista;
  color: string;
  diseno?: DisenoEnPrenda | null;
  editable?: boolean;
  anchoMaxCm?: number;
  onMover?: (x: number, y: number) => void;
  onEscalar?: (anchoCm: number) => void;
  className?: string;
}

function limitar(pct: number, tamano: number, total: number): number {
  if (tamano >= total) return 50;
  const min = ((tamano / 2) / total) * 100;
  return Math.min(100 - min, Math.max(min, pct));
}

export function Camiseta({
  vista,
  color,
  diseno,
  editable = false,
  anchoMaxCm,
  onMover,
  onEscalar,
  className,
}: Props) {
  const uid = useId().replaceAll(':', '');
  const svg = useRef<SVGSVGElement>(null);
  const modo = useRef<'mover' | 'escalar' | null>(null);
  const [activo, setActivo] = useState(false);

  const area = AREAS[vista];
  const oscuro = ['#1F1B1A', '#1E3A5F', '#166534', '#B91C1C'].includes(color.toUpperCase());
  const escalaVista = vista === 'Manga' ? area.w / ANCHO_REAL_CM.Manga : UNIDADES_POR_CM;
  const maxCm = anchoMaxCm ?? ANCHO_REAL_CM[vista];

  const w = diseno ? diseno.anchoCm * escalaVista : 0;
  const h = diseno ? w * diseno.proporcion : 0;
  const cx = diseno ? area.x + (limitar(diseno.x, w, area.w) / 100) * area.w : 0;
  const cy = diseno ? area.y + (limitar(diseno.y, h, area.h) / 100) * area.h : 0;
  const rotacion = diseno?.rotacion ?? 0;

  const centradoX = diseno ? Math.abs(diseno.x - 50) < 1.8 : false;
  const centradoY = diseno ? Math.abs(diseno.y - 50) < 1.8 : false;

  function puntoSvg(e: PointerEvent<SVGElement>): DOMPoint | null {
    if (!svg.current) return null;
    const ctm = svg.current.getScreenCTM();
    if (!ctm) return null;
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
  }

  function mover(e: PointerEvent<SVGElement>) {
    if (!modo.current || !diseno) return;
    const p = puntoSvg(e);
    if (!p) return;

    if (modo.current === 'mover' && onMover) {
      let x = limitar(((p.x - area.x) / area.w) * 100, w, area.w);
      let y = limitar(((p.y - area.y) / area.h) * 100, h, area.h);
      if (Math.abs(x - 50) < 1.8) x = 50;
      if (Math.abs(y - 50) < 1.8) y = 50;
      onMover(Math.round(x * 100) / 100, Math.round(y * 100) / 100);
      return;
    }

    if (modo.current === 'escalar' && onEscalar) {
      const nuevoAnchoPx = Math.max(10 * escalaVista, Math.abs(p.x - cx) * 2);
      const cm = Math.min(maxCm, Math.max(10, Math.round((nuevoAnchoPx / escalaVista) * 2) / 2));
      onEscalar(cm);
    }
  }

  function soltar() {
    modo.current = null;
    setActivo(false);
  }

  const rutaPrenda = vista === 'Manga' ? SILUETA_MANGA : SILUETA_CUERPO;
  const altoAreaCm = Math.round((area.h / area.w) * ANCHO_REAL_CM[vista]);

  return (
    <svg
      ref={svg}
      viewBox="0 0 500 560"
      className={`touch-none select-none ${className ?? ''}`}
      role="img"
      aria-label={`Vista previa: ${vista.toLowerCase()} de la camiseta`}
      onPointerMove={mover}
      onPointerUp={soltar}
      onPointerLeave={soltar}
    >
      <defs>
        <clipPath id={`clip-area-${uid}`}>
          <rect x={area.x} y={area.y} width={area.w} height={area.h} rx="4" />
        </clipPath>
        <clipPath id={`clip-prenda-${uid}`}>
          <path d={rutaPrenda} />
        </clipPath>
        <linearGradient id={`luz-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={oscuro ? '0.16' : '0.35'} />
          <stop offset="45%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity={oscuro ? '0.28' : '0.14'} />
        </linearGradient>
        <linearGradient id={`pliegue-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#000000" stopOpacity="0.14" />
          <stop offset="16%" stopColor="#000000" stopOpacity="0" />
          <stop offset="84%" stopColor="#000000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.14" />
        </linearGradient>
        <filter id={`sombra-${uid}`} x="-10%" y="-10%" width="120%" height="125%">
          <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#271A16" floodOpacity="0.16" />
        </filter>
      </defs>

      <g filter={`url(#sombra-${uid})`}>
        <path
          d={rutaPrenda}
          fill={color}
          stroke={oscuro ? '#3A2E2B' : '#D6C7C0'}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <g clipPath={`url(#clip-prenda-${uid})`} pointerEvents="none">
          <rect x="0" y="0" width="500" height="560" fill={`url(#luz-${uid})`} />
          <rect x="0" y="0" width="500" height="560" fill={`url(#pliegue-${uid})`} />
          {vista !== 'Manga' ? (
            <>
              <path
                d={vista === 'Frente' ? 'M174 42 C196 86 304 86 326 42' : 'M174 42 C196 60 304 60 326 42'}
                fill="none"
                stroke="#000000"
                strokeOpacity={oscuro ? '0.45' : '0.16'}
                strokeWidth="9"
              />
              {vista === 'Frente' && (
                <path
                  d="M180 42 C202 72 298 72 320 42 L305 28 C280 44 220 44 195 28 Z"
                  fill={color}
                  opacity="0.85"
                />
              )}
              <path
                d="M112 178 Q128 122 86 74 M388 178 Q372 122 414 74"
                fill="none"
                stroke="#000000"
                strokeOpacity={oscuro ? '0.35' : '0.12'}
                strokeWidth="2.5"
                strokeDasharray="4 4"
              />
              <path d="M112 530 H388" stroke="#000000" strokeOpacity={oscuro ? '0.35' : '0.1'} strokeWidth="2" strokeDasharray="3 3" />
            </>
          ) : (
            <>
              <path
                d="M192 52 Q250 74 308 52"
                fill="none"
                stroke="#000000"
                strokeOpacity={oscuro ? '0.45' : '0.16'}
                strokeWidth="7"
              />
              <path
                d="M152 82 C205 112 295 112 348 82"
                fill="none"
                stroke="#000000"
                strokeOpacity={oscuro ? '0.4' : '0.14'}
                strokeWidth="3"
                strokeDasharray="4 4"
              />
              <path
                d="M126 356 L374 356 L374 374 L126 374 Z"
                fill="#000000"
                opacity={oscuro ? '0.32' : '0.1'}
              />
              <path
                d="M126 356 L374 356"
                fill="none"
                stroke="#000000"
                strokeOpacity={oscuro ? '0.5' : '0.18'}
                strokeWidth="2.5"
              />
              <path
                d="M128 342 L372 342 M128 348 L372 348"
                fill="none"
                stroke="#000000"
                strokeOpacity={oscuro ? '0.35' : '0.12'}
                strokeWidth="1.8"
                strokeDasharray="3 3"
              />
              <path
                d="M250 374 L250 532"
                fill="none"
                stroke="#000000"
                strokeOpacity={oscuro ? '0.28' : '0.08'}
                strokeWidth="2"
                strokeDasharray="4 4"
              />
              <path d="M138 528 H362" stroke="#000000" strokeOpacity={oscuro ? '0.35' : '0.1'} strokeWidth="2" strokeDasharray="3 3" />
            </>
          )}
        </g>
      </g>

      <rect
        x={area.x}
        y={area.y}
        width={area.w}
        height={area.h}
        rx="4"
        fill="none"
        stroke={oscuro ? '#EEE6E3' : '#9D795F'}
        strokeDasharray="5 4"
        strokeWidth="1.5"
        opacity={editable ? '0.85' : '0.45'}
      />

      {editable && activo && centradoX && (
        <line
          x1={area.x + area.w / 2}
          y1={area.y}
          x2={area.x + area.w / 2}
          y2={area.y + area.h}
          stroke="#DEBB96"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
      )}
      {editable && activo && centradoY && (
        <line
          x1={area.x}
          y1={area.y + area.h / 2}
          x2={area.x + area.w}
          y2={area.y + area.h / 2}
          stroke="#DEBB96"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
      )}

      {diseno && (
        <g clipPath={`url(#clip-area-${uid})`}>
          <g transform={rotacion ? `rotate(${rotacion} ${cx} ${cy})` : undefined}>
            <image
              href={diseno.src}
              x={cx - w / 2}
              y={cy - h / 2}
              width={w}
              height={h}
              preserveAspectRatio="xMidYMid meet"
              style={{
                cursor: editable ? 'grab' : 'default',
                mixBlendMode: oscuro ? 'normal' : 'multiply',
              }}
              onPointerDown={(e) => {
                if (!editable) return;
                modo.current = 'mover';
                setActivo(true);
                (e.target as Element).setPointerCapture(e.pointerId);
              }}
            />
            {editable && (
              <g>
                <rect
                  x={cx - w / 2}
                  y={cy - h / 2}
                  width={w}
                  height={h}
                  fill="none"
                  stroke={oscuro ? '#DEBB96' : '#271A16'}
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                  pointerEvents="none"
                />
                {onEscalar &&
                  [
                    [cx - w / 2, cy - h / 2],
                    [cx + w / 2, cy - h / 2],
                    [cx - w / 2, cy + h / 2],
                    [cx + w / 2, cy + h / 2],
                  ].map(([hx, hy], idx) => (
                    <rect
                      key={idx}
                      x={hx - 6}
                      y={hy - 6}
                      width="12"
                      height="12"
                      rx="3"
                      fill="#FFFFFF"
                      stroke="#271A16"
                      strokeWidth="2"
                      style={{ cursor: 'nwse-resize' }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        modo.current = 'escalar';
                        setActivo(true);
                        (e.target as Element).setPointerCapture(e.pointerId);
                      }}
                    />
                  ))}
              </g>
            )}
          </g>
        </g>
      )}

      <text x="250" y="556" textAnchor="middle" fontSize="13" fill="#9D795F" fontWeight="500">
        {vista} · área imprimible {ANCHO_REAL_CM[vista]}×{altoAreaCm} cm
      </text>
    </svg>
  );
}
