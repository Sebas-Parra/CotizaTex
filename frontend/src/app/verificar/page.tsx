'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/Toast';
import { Cargando } from '@/components/ui';
import { api } from '@/lib/api';

function Verificacion() {
  const token = useSearchParams().get('token');
  const { notificar } = useToast();
  const [estado, setEstado] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const hecho = useRef(false);

  useEffect(() => {
    if (hecho.current) return;
    hecho.current = true;
    if (!token) {
      const msg = 'El enlace de verificación es inválido.';
      setEstado({ ok: false, mensaje: msg });
      notificar(msg, 'error');
      return;
    }
    api<{ mensaje: string }>(`auth/verificar?token=${encodeURIComponent(token)}`)
      .then((r) => {
        setEstado({ ok: true, mensaje: r.mensaje });
        notificar(r.mensaje, 'exito');
      })
      .catch((e) => {
        setEstado({ ok: false, mensaje: e.message });
        notificar(e.message, 'error');
      });
  }, [token, notificar]);

  return (
    <div className="grid min-h-[calc(100dvh-7.5rem)] place-items-center py-4">
      <div className="mx-auto w-full max-w-md tarjeta space-y-5 text-center">
      <span
        className={`mx-auto grid h-12 w-12 place-items-center rounded-2xl text-xl font-bold ${
          !estado
            ? 'bg-arena-clara text-cafe'
            : estado.ok
              ? 'bg-emerald-100 text-emerald-900'
              : 'bg-red-100 text-red-900'
        }`}
      >
        {!estado ? '⋯' : estado.ok ? '✓' : '!'}
      </span>
      <h1>Verificación de cuenta</h1>
      {!estado && <Cargando texto="Verificando tu correo…" />}
      {estado && <p className="text-sm text-cafe-medio">{estado.mensaje}</p>}
      {estado?.ok && <Link href="/login?verificado=1" className="btn-primario w-full">Iniciar sesión</Link>}
      {estado && !estado.ok && (
        <p className="text-sm text-cafe-medio">Si el enlace expiró, intenta iniciar sesión para solicitar uno nuevo.</p>
      )}
    </div>
    </div>
  );
}

export default function Verificar() {
  return (
    <Suspense>
      <Verificacion />
    </Suspense>
  );
}
