'use client';

import { createContext, useCallback, useContext, useState } from 'react';

type TipoToast = 'exito' | 'error' | 'aviso' | 'info';

interface ToastItem {
  id: number;
  mensaje: string;
  tipo: TipoToast;
}

interface ContextoToast {
  notificar: (mensaje: string, tipo?: TipoToast) => void;
}

const ToastContext = createContext<ContextoToast>({ notificar: () => undefined });

const ESTILOS: Record<TipoToast, string> = {
  exito: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  error: 'border-red-300 bg-red-50 text-red-900',
  aviso: 'border-amber-300 bg-amber-50 text-amber-900',
  info: 'border-piedra bg-white text-cafe',
};

let secuencia = 0;

export function ProveedorToast({ children }: { children: React.ReactNode }) {
  const [lista, setLista] = useState<ToastItem[]>([]);

  const cerrar = useCallback((id: number) => {
    setLista((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notificar = useCallback(
    (mensaje: string, tipo: TipoToast = 'info') => {
      const id = ++secuencia;
      setLista((prev) => [...prev.slice(-3), { id, mensaje, tipo }]);
      window.setTimeout(() => cerrar(id), 4500);
    },
    [cerrar],
  );

  return (
    <ToastContext.Provider value={{ notificar }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
      >
        {lista.map((t) => (
          <div
            key={t.id}
            role={t.tipo === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg ${ESTILOS[t.tipo]}`}
          >
            <span>{t.mensaje}</span>
            <button
              type="button"
              onClick={() => cerrar(t.id)}
              aria-label="Cerrar notificación"
              className="shrink-0 font-bold opacity-70 hover:opacity-100"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ContextoToast {
  return useContext(ToastContext);
}
