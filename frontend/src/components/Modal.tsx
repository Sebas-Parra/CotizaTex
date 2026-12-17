'use client';

import { useEffect } from 'react';

export function Modal({
  abierto,
  titulo,
  subtitulo,
  ancho = 'normal',
  onCerrar,
  children,
}: {
  abierto: boolean;
  titulo: string;
  subtitulo?: string;
  ancho?: 'normal' | 'amplio';
  onCerrar: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!abierto) return;
    function alPresionar(e: KeyboardEvent) {
      if (e.key === 'Escape') onCerrar();
    }
    window.addEventListener('keydown', alPresionar);
    return () => window.removeEventListener('keydown', alPresionar);
  }, [abierto, onCerrar]);

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Cerrar ventana"
        onClick={onCerrar}
        className="absolute inset-0 cursor-default bg-black/45 backdrop-blur-[1px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-titulo"
        className={`relative max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-piedra/60 bg-white p-6 shadow-2xl ${
          ancho === 'amplio' ? 'max-w-4xl' : 'max-w-lg'
        }`}
      >
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-piedra/40 pb-3">
          <div>
            <h2 id="modal-titulo" className="text-lg font-bold text-cafe">
              {titulo}
            </h2>
            {subtitulo && <p className="mt-0.5 text-xs text-cafe-medio">{subtitulo}</p>}
          </div>
          <button
            type="button"
            aria-label="Cerrar ventana"
            onClick={onCerrar}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-cafe-medio transition hover:bg-crema hover:text-cafe"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
