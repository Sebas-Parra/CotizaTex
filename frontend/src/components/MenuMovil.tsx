'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { CerrarSesion } from './CerrarSesion';

export function MenuMovil({
  enlaces,
  email,
}: {
  enlaces: Array<[string, string]>;
  email: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);

  function cerrar() {
    if (ref.current) ref.current.open = false;
  }

  return (
    <details ref={ref} className="relative md:hidden">
      <summary className="list-none rounded-lg px-3 py-2 text-sm ring-1 ring-white/30 [&::-webkit-details-marker]:hidden">
        Menú
      </summary>
      <div className="absolute right-0 mt-2 w-64 rounded-xl bg-white p-2 text-cafe shadow-xl">
        <p className="truncate px-3 py-2 text-xs text-cafe-medio">{email}</p>
        {enlaces.map(([href, texto]) => (
          <Link
            key={href}
            href={href}
            onClick={cerrar}
            className="block rounded-lg px-3 py-3 text-sm hover:bg-crema"
          >
            {texto}
          </Link>
        ))}
        <div className="border-t border-piedra/50 pt-2">
          <CerrarSesion oscuro />
        </div>
      </div>
    </details>
  );
}
