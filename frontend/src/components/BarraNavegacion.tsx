'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function esRutaActiva(pathname: string, href: string) {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function BarraNavegacion({ enlaces }: { enlaces: Array<[string, string]> }) {
  const pathname = usePathname();

  return (
    <nav className="hidden border-t border-white/10 bg-[#35231D] md:block" aria-label="Principal">
      <div className="mx-auto flex max-w-6xl items-center gap-1.5 overflow-x-auto px-4 py-2">
        {enlaces.map(([href, texto]) => {
          const activa = esRutaActiva(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={activa ? 'page' : undefined}
              className={`whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm transition ${
                activa
                  ? 'bg-arena font-bold text-cafe shadow-sm'
                  : 'font-medium text-crema/85 hover:bg-white/10 hover:text-white'
              }`}
            >
              {texto}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
