'use client';

import { useEffect, useState } from 'react';
import { Camiseta } from './Camiseta';
import type { Vista } from '@/lib/prenda';

interface Muestra {
  titulo: string;
  prompt: string;
  color: string;
  vista: Vista;
  zonaTexto: string;
  anchoCm: number;
  src: string;
}

const svgData = (contenido: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${contenido}</svg>`)}`;

const MUESTRAS: Muestra[] = [
  {
    titulo: 'Club deportivo · Pecho',
    prompt: '«león dorado geométrico para equipo»',
    color: '#1F1B1A',
    vista: 'Frente',
    zonaTexto: 'Frente · 20 cm',
    anchoCm: 20,
    src: svgData(
      '<polygon points="100,20 164,62 146,144 100,174 54,144 36,62" fill="#DEBB96"/><polygon points="100,44 140,74 126,126 100,144 74,126 60,74" fill="#271A16"/><text x="100" y="102" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="bold" fill="#DEBB96">LEONES</text>',
    ),
  },
  {
    titulo: 'Emprendimiento · Espalda',
    prompt: '«montañas andinas minimalistas en blanco»',
    color: '#1E3A5F',
    vista: 'Espalda',
    zonaTexto: 'Espalda · 24 cm',
    anchoCm: 24,
    src: svgData(
      '<rect x="20" y="25" width="160" height="150" rx="22" fill="#EEE6E3"/><path d="M36 135 80 65l28 42 20-26 36 54Z" fill="#9D795F"/><circle cx="136" cy="56" r="14" fill="#DEBB96"/>',
    ),
  },
  {
    titulo: 'Marca personal · Pecho',
    prompt: '«insignia circular café y crema»',
    color: '#FFFFFF',
    vista: 'Frente',
    zonaTexto: 'Frente · 16 cm',
    anchoCm: 16,
    src: svgData(
      '<circle cx="100" cy="100" r="82" fill="#271A16"/><circle cx="100" cy="100" r="64" fill="none" stroke="#DEBB96" stroke-width="6"/><text x="100" y="108" text-anchor="middle" font-family="sans-serif" font-size="30" font-weight="bold" fill="#EEE6E3">CTX</text>',
    ),
  },
  {
    titulo: 'Evento · Pecho',
    prompt: '«colibrí geométrico estilo botánico»',
    color: '#166534',
    vista: 'Frente',
    zonaTexto: 'Frente · 18 cm',
    anchoCm: 18,
    src: svgData(
      '<circle cx="100" cy="100" r="76" fill="#EEE6E3"/><path d="M62 118c26-44 58-58 90-54-16 24-28 44-54 62l-36-8Z" fill="#9D795F"/><path d="M98 78 148 56 110 96Z" fill="#DEBB96"/>',
    ),
  },
];

export function CarruselMuestras() {
  const [indice, setIndice] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIndice((i) => (i + 1) % MUESTRAS.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, []);

  const actual = MUESTRAS[indice];
  const anterior = () => setIndice((i) => (i - 1 + MUESTRAS.length) % MUESTRAS.length);
  const siguiente = () => setIndice((i) => (i + 1) % MUESTRAS.length);

  return (
    <div className="tarjeta relative overflow-hidden bg-gradient-to-br from-white via-crema/40 to-arena-clara/60 p-6">
      <div className="mb-3 flex items-center justify-between gap-2 text-xs text-cafe-medio">
        <span className="font-semibold text-cafe">{actual.titulo}</span>
        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-900">
          Alta nitidez
        </span>
      </div>

      <div className="relative rounded-2xl bg-[radial-gradient(#C9B5AC_1px,transparent_1px)] p-3 [background-size:14px_14px]">
        <button
          type="button"
          onClick={anterior}
          aria-label="Ejemplo anterior"
          className="absolute left-2.5 top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-piedra/80 bg-white/95 text-cafe shadow-sm transition hover:bg-arena"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6" />
          </svg>
        </button>

        <Camiseta
          vista={actual.vista}
          color={actual.color}
          diseno={{ src: actual.src, anchoCm: actual.anchoCm, proporcion: 1, x: 50, y: 42 }}
          className="mx-auto w-full max-w-[270px]"
        />

        <button
          type="button"
          onClick={siguiente}
          aria-label="Siguiente ejemplo"
          className="absolute right-2.5 top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-piedra/80 bg-white/95 text-cafe shadow-sm transition hover:bg-arena"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 18l6-6-6-6" />
          </svg>
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-piedra/50 bg-white/90 px-3.5 py-2.5 text-xs">
        <span className="truncate font-medium text-cafe/80">
          IA: {actual.prompt}
        </span>
        <span className="font-bold text-cafe">{actual.zonaTexto}</span>
      </div>

      <div className="mt-3 flex items-center justify-center gap-2">
        {MUESTRAS.map((m, i) => (
          <button
            key={m.titulo}
            type="button"
            aria-label={`Ver ejemplo ${i + 1}: ${m.titulo}`}
            onClick={() => setIndice(i)}
            className={`h-2 rounded-full transition-all ${
              i === indice ? 'w-6 bg-cafe' : 'w-2 bg-piedra hover:bg-cafe-medio'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
