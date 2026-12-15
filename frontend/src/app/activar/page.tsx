'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useState } from 'react';
import { Alerta } from '@/components/ui';
import { api } from '@/lib/api';

function Activacion() {
  const token = useSearchParams().get('token') ?? '';
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    if (d.get('contrasena') !== d.get('confirmacion')) return setError('Las contraseñas no coinciden');
    try {
      await api('auth/activar-encargado', { method: 'POST', json: { token, contrasena: d.get('contrasena') } });
      setListo(true);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-md tarjeta space-y-4">
      <h1>Activa tu cuenta de encargado</h1>
      {listo ? (
        <>
          <Alerta tipo="exito">Cuenta activada. Ya puedes iniciar sesión.</Alerta>
          <Link href="/login" className="btn-primario w-full">Iniciar sesión</Link>
        </>
      ) : (
        <form onSubmit={enviar} className="space-y-4">
          {error && <Alerta>{error}</Alerta>}
          <div>
            <label className="etiqueta" htmlFor="contrasena">Nueva contraseña</label>
            <input id="contrasena" name="contrasena" type="password" minLength={8} required autoComplete="new-password" className="campo" />
          </div>
          <div>
            <label className="etiqueta" htmlFor="confirmacion">Confirma la contraseña</label>
            <input id="confirmacion" name="confirmacion" type="password" minLength={8} required autoComplete="new-password" className="campo" />
          </div>
          <button className="btn-primario w-full" disabled={!token}>Activar cuenta</button>
        </form>
      )}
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
