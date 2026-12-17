'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';

function FormularioLogin() {
  const params = useSearchParams();
  const { notificar } = useToast();
  const [requiereVerificar, setRequiereVerificar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [correo, setCorreo] = useState('');
  const verificado = params.get('verificado');

  useEffect(() => {
    if (verificado) notificar('Tu cuenta está lista. Ya puedes ingresar.', 'exito');
  }, [verificado, notificar]);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRequiereVerificar(false);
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
      const msg = (err as Error).message;
      notificar(msg, 'error');
      setRequiereVerificar(msg.includes('verificar') && correo.includes('@'));
      setEnviando(false);
    }
  }

  async function reenviar() {
    try {
      await fetch('/bff/auth/reenviar-verificacion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo }),
      });
      notificar('Te enviamos un nuevo enlace de verificación.', 'exito');
      setRequiereVerificar(false);
    } catch {
      notificar('No se pudo reenviar el enlace.', 'error');
    }
  }

  return (
    <div className="grid min-h-[calc(100dvh-7.5rem)] place-items-center py-4">
      <div className="mx-auto grid w-full max-w-4xl overflow-hidden rounded-3xl border border-piedra/60 bg-white shadow-[0_20px_50px_rgb(39,26,22,0.08)] lg:grid-cols-[0.95fr_1.05fr]">
      <aside className="flex flex-col justify-between bg-cafe p-8 text-crema sm:p-10">
        <div className="space-y-4">
          <span className="inline-block rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-arena">
            Estudio textil
          </span>
          <h2 className="text-2xl font-bold leading-snug sm:text-3xl">
            Tu taller de sublimación en línea
          </h2>
          <p className="text-sm leading-relaxed text-crema/75">
            Diseña con inteligencia artificial, valida la nitidez de tus estampados y sigue cada pedido en tiempo real.
          </p>
        </div>

        <ul className="mt-8 space-y-3 border-t border-white/15 pt-6 text-sm text-crema/85">
          <li className="flex items-center gap-2.5">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-arena text-xs font-bold text-cafe">✓</span>
            <span>Cotizaciones exactas al instante</span>
          </li>
          <li className="flex items-center gap-2.5">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-arena text-xs font-bold text-cafe">✓</span>
            <span>Vista previa 2D interactiva en centímetros</span>
          </li>
          <li className="flex items-center gap-2.5">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-arena text-xs font-bold text-cafe">✓</span>
            <span>Seguimiento desde aprobación hasta entrega</span>
          </li>
        </ul>
      </aside>

      <div className="flex flex-col justify-center space-y-5 p-8 sm:p-10">
        <div>
          <h1>Inicia sesión</h1>
          <p className="mt-1 text-sm text-cafe-medio">Usa tu correo o nombre de usuario.</p>
        </div>

        {requiereVerificar && (
          <p className="text-sm text-cafe-medio">
            ¿Aún no verificas tu correo?{' '}
            <button type="button" onClick={reenviar} className="font-semibold text-cafe underline">
              Reenviar enlace de activación
            </button>
          </p>
        )}

        <form onSubmit={enviar} className="space-y-4">
          <div>
            <label htmlFor="correo" className="etiqueta">Correo o usuario</label>
            <input
              id="correo"
              name="correo"
              required
              autoComplete="username"
              placeholder="tu@correo.com"
              className="campo"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="contrasena" className="etiqueta">Contraseña</label>
            <input
              id="contrasena"
              name="contrasena"
              type="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              className="campo"
            />
          </div>
          <button type="submit" className="btn-primario w-full" disabled={enviando}>
            {enviando ? 'Ingresando…' : 'Ingresar'}
          </button>
        </form>

        <p className="border-t border-piedra/40 pt-4 text-center text-sm text-cafe-medio">
          ¿No tienes cuenta?{' '}
          <Link href="/registro" className="font-semibold text-cafe underline">
            Regístrate gratis
          </Link>
        </p>
      </div>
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
