'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useState } from 'react';
import { useToast } from '@/components/Toast';
import { api } from '@/lib/api';

function Activacion() {
  const token = useSearchParams().get('token') ?? '';
  const { notificar } = useToast();
  const [listo, setListo] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    if (d.get('contrasena') !== d.get('confirmacion')) {
      notificar('Las contraseñas no coinciden', 'error');
      return;
    }
    try {
      await api('auth/activar-encargado', { method: 'POST', json: { token, contrasena: d.get('contrasena') } });
      setListo(true);
      notificar('Cuenta activada. Ya puedes iniciar sesión.', 'exito');
    } catch (err) {
      notificar((err as Error).message, 'error');
    }
  }

  return (
    <div className="grid min-h-[calc(100dvh-7.5rem)] place-items-center py-4">
      <div className="mx-auto w-full max-w-md tarjeta space-y-5">
      <div className="text-center">
        <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-arena-clara text-xl font-bold text-cafe">
          {listo ? '✓' : '🔑'}
        </span>
        <h1>Activa tu cuenta</h1>
        <p className="mt-1 text-sm text-cafe-medio">Define tu contraseña de acceso para producción.</p>
      </div>
      {listo ? (
        <div className="space-y-4">
          <p className="text-center text-sm font-medium text-emerald-800">Tu cuenta ya está activa y lista para ingresar.</p>
          <Link href="/login" className="btn-primario w-full">Iniciar sesión</Link>
        </div>
      ) : (
        <form onSubmit={enviar} className="space-y-4">
          <div>
            <label className="etiqueta" htmlFor="contrasena">Nueva contraseña</label>
            <input id="contrasena" name="contrasena" type="password" minLength={8} required autoComplete="new-password" className="campo" />
          </div>
          <div>
            <label className="etiqueta" htmlFor="confirmacion">Confirma la contraseña</label>
            <input id="confirmacion" name="confirmacion" type="password" minLength={8} required autoComplete="new-password" className="campo" />
          </div>
          <button type="submit" className="btn-primario w-full" disabled={!token}>Activar cuenta</button>
        </form>
      )}
    </div>
    </div>
  );
}

export default function Activar() {
  return (
    <Suspense>
      <Activacion />
    </Suspense>
  );
}
