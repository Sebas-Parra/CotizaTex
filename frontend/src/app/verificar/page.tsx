'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Alerta, Cargando } from '@/components/ui';
import { api } from '@/lib/api';

function Verificacion() {
  const token = useSearchParams().get('token');
  const [estado, setEstado] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const hecho = useRef(false);

  useEffect(() => {
    if (hecho.current) return;
    hecho.current = true;
    if (!token) {
      setEstado({ ok: false, mensaje: 'El enlace de verificación es inválido.' });
      return;
    }
    api<{ mensaje: string }>(`auth/verificar?token=${encodeURIComponent(token)}`)
      .then((r) => setEstado({ ok: true, mensaje: r.mensaje }))
      .catch((e) => setEstado({ ok: false, mensaje: e.message }));
  }, [token]);

  return (
    <div className="mx-auto max-w-md tarjeta space-y-4 text-center">
      <h1>Verificación de cuenta</h1>
      {!estado && <Cargando texto="Verificando tu correo…" />}
      {estado && <Alerta tipo={estado.ok ? 'exito' : 'error'}>{estado.mensaje}</Alerta>}
      {estado?.ok && <Link href="/login?verificado=1" className="btn-primario">Iniciar sesión</Link>}
      {estado && !estado.ok && <p className="text-sm text-cafe-medio">Si el enlace expiró, intenta iniciar sesión para solicitar uno nuevo.</p>}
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
