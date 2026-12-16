import Link from 'next/link';
import { cookies } from 'next/headers';
import { COOKIE_TOKEN, leerToken } from '@/lib/sesion';
import type { Rol } from '@/lib/tipos';
import { CerrarSesion } from './CerrarSesion';
import { MenuMovil } from './MenuMovil';

const MENUS: Record<Rol, Array<[string, string]>> = {
  CLIENTE: [
    ['/cliente/pedido/nuevo', 'Arma tu pedido'],
    ['/cliente/pedidos', 'Mis pedidos'],
  ],
  ADMIN: [
    ['/admin/cotizaciones', 'Cotizaciones'],
    ['/admin/pedidos', 'Pedidos y pagos'],
    ['/admin/catalogo', 'Catálogo y tarifas'],
    ['/admin/encargados', 'Encargados'],
    ['/admin/reportes', 'Reportes'],
    ['/admin/bitacora', 'Bitácora'],
  ],
  PRODUCCION: [['/produccion', 'Tablero de producción']],
};

export function Encabezado() {
  const usuario = leerToken(cookies().get(COOKIE_TOKEN)?.value);
  const enlaces = usuario ? usuario.roles.flatMap((r) => MENUS[r] ?? []) : [];

  return (
    <header className="sticky top-0 z-30 bg-cafe text-crema shadow">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-arena text-cafe">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
              <path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3c-.5 1.7-2 3-4 3S8.5 4.7 8 3Z" />
            </svg>
          </span>
          CotizaTex
        </Link>

        {usuario ? (
          <>
            <nav className="hidden items-center gap-1 md:flex" aria-label="Principal">
              {enlaces.map(([href, texto]) => (
                <Link key={href} href={href} className="rounded-lg px-3 py-2 text-sm hover:bg-white/10">
                  {texto}
                </Link>
              ))}
              <span className="ml-2 hidden max-w-[14rem] truncate text-xs text-arena lg:inline" title={usuario.email}>
                {usuario.nombre}
              </span>
              <CerrarSesion />
            </nav>
            <MenuMovil enlaces={enlaces} email={usuario.email} />
          </>
        ) : (
          <nav className="flex items-center gap-2 text-sm">
            <Link href="/login" className="rounded-lg px-3 py-2 hover:bg-white/10">
              Iniciar sesión
            </Link>
            <Link href="/registro" className="rounded-lg bg-arena px-3 py-2 font-semibold text-cafe hover:bg-arena-clara">
              Crear cuenta
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}
