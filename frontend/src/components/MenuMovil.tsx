'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef } from 'react';
import { esRutaActiva } from './BarraNavegacion';
import { CerrarSesion } from './CerrarSesion';

export function MenuMovil({
  enlaces,
  nombre,
  email,
  autenticado,
}: {
  enlaces: Array<[string, string]>;
  nombre?: string;
  email?: string;
  autenticado: boolean;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();

  function cerrar() {
    if (ref.current) ref.current.open = false;
  }

  return (
    <details ref={ref} className="relative md:hidden">
      <summary className="list-none rounded-lg px-3 py-2 text-sm ring-1 ring-white/30 [&::-webkit-details-marker]:hidden">
        Menú
      </summary>
      <div className="absolute right-0 mt-2 w-64 rounded-xl bg-white p-2 text-cafe shadow-xl">
        {(nombre || email) && (
          <div className="border-b border-piedra/40 px-3 py-2">
            {nombre && <p className="truncate text-sm font-bold text-cafe">{nombre}</p>}
            {email && <p className="truncate text-xs text-cafe-medio">{email}</p>}
          </div>
        )}
        <div className="my-1 space-y-1">
          {enlaces.map(([href, texto]) => {
            const activa = esRutaActiva(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                onClick={cerrar}
                aria-current={activa ? 'page' : undefined}
                className={`block rounded-lg px-3 py-2.5 text-sm transition ${
                  activa ? 'bg-cafe font-bold text-arena' : 'hover:bg-crema'
                }`}
              >
                {texto}
              </Link>
            );
          })}
        </div>
        <div className="border-t border-piedra/50 pt-2">
          {autenticado ? (
            <CerrarSesion oscuro />
          ) : (
            <div className="grid gap-1.5 p-1">
              <Link href="/login" onClick={cerrar} className="btn-secundario w-full text-center">
                Iniciar sesión
              </Link>
              <Link href="/registro" onClick={cerrar} className="btn-primario w-full text-center">
                Crear cuenta
              </Link>
            </div>
          )}
        </div>
      </div>
    </details>
  );
}
