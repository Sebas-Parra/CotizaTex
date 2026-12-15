'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useState } from 'react';
import { Alerta } from '@/components/ui';

function FormularioLogin() {
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [reenviado, setReenviado] = useState(false);
  const [correo, setCorreo] = useState('');

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    const datos = new FormData(e.currentTarget);
    try {
      const resp = await fetch('/bff/sesion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo: datos.get('correo'), contrasena: datos.get('contrasena') }),
      });
      const cuerpo = await resp.json();
      if (!resp.ok) throw new Error(cuerpo.mensaje ?? 'No se pudo iniciar sesión');
      const siguiente = params.get('next');
      window.location.href = siguiente?.startsWith('/') && !siguiente.startsWith('//') ? siguiente : cuerpo.inicio;
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  }

  async function reenviar() {
    await fetch('/bff/auth/reenviar-verificacion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ correo }),
    });
    setReenviado(true);
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="tarjeta space-y-5">
        <div>
          <h1>Inicia sesión</h1>
          <p className="mt-1 text-sm text-cafe-medio">Usa tu correo o nombre de usuario.</p>
        </div>
        {params.get('verificado') && <Alerta tipo="exito">Tu cuenta está lista. Ya puedes ingresar.</Alerta>}
        {error && (
          <Alerta>
            {error}
            {error.includes('verificar') && correo.includes('@') && !reenviado && (
              <button type="button" onClick={reenviar} className="ml-1 font-semibold underline">
                Reenviar enlace
              </button>
            )}
            {reenviado && <span className="ml-1">Te enviamos un nuevo enlace.</span>}
          </Alerta>
        )}
        <form onSubmit={enviar} className="space-y-4">
          <div>
            <label htmlFor="correo" className="etiqueta">Correo o usuario</label>
            <input id="correo" name="correo" required autoComplete="username" className="campo" value={correo} onChange={(e) => setCorreo(e.target.value)} />
          </div>
          <div>
            <label htmlFor="contrasena" className="etiqueta">Contraseña</label>
            <input id="contrasena" name="contrasena" type="password" required autoComplete="current-password" className="campo" />
          </div>
          <button className="btn-primario w-full" disabled={enviando}>
            {enviando ? 'Ingresando…' : 'Ingresar'}
          </button>
        </form>
        <p className="text-center text-sm">
          ¿No tienes cuenta?{' '}
          <Link href="/registro" className="font-semibold underline">
            Regístrate
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function Login() {
  return (
    <Suspense>
      <FormularioLogin />
    </Suspense>
  );
}
