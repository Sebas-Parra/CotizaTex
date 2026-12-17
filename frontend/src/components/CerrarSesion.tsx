'use client';

import { invalidarCache } from '@/lib/cache';
import { invalidarCuentaPago } from '@/lib/cuenta-cache';

export function CerrarSesion({ oscuro = false }: { oscuro?: boolean }) {
  async function salir() {
    invalidarCache();
    invalidarCuentaPago();
    await fetch('/bff/sesion', { method: 'DELETE' });
    window.location.href = '/';
  }
  return (
    <button
      type="button"
      onClick={salir}
      className={
        oscuro
          ? 'w-full rounded-lg px-3 py-3 text-left text-sm hover:bg-crema'
          : 'rounded-lg px-3 py-2 text-sm text-arena hover:bg-white/10'
      }
    >
      Cerrar sesión
    </button>
  );
}
