import Link from 'next/link';
import { cookies } from 'next/headers';
import { COOKIE_TOKEN, leerToken } from '@/lib/sesion';
import type { Rol } from '@/lib/tipos';
import { BarraNavegacion } from './BarraNavegacion';
import { CerrarSesion } from './CerrarSesion';
import { MenuMovil } from './MenuMovil';

const ENLACES_PUBLICOS: Array<[string, string]> = [
  ['/', 'Inicio'],
  ['/quienes-somos', 'Quiénes somos'],
];

const ETIQUETA_ROL: Record<Rol, string> = {
  CLIENTE: 'Cliente',
  ADMIN: 'Administrador',
  PRODUCCION: 'Producción',
};

const MENUS: Record<Rol, Array<[string, string]>> = {
  CLIENTE: [
    ['/', 'Inicio'],
    ['/quienes-somos', 'Quiénes somos'],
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
  const enlaces = usuario ? usuario.roles.flatMap((r) => MENUS[r] ?? []) : ENLACES_PUBLICOS;
  const rolPrincipal = usuario?.roles[0];

  return (
    <header className="sticky top-0 z-30 bg-cafe text-crema shadow-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-arena text-cafe">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
              <path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3c-.5 1.7-2 3-4 3S8.5 4.7 8 3Z" />
            </svg>
          </span>
          CotizaTex
        </Link>

        {usuario ? (
          <>
            <div className="hidden items-center gap-3 md:flex">
              <div className="flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5">
                <span className="max-w-[14rem] truncate text-sm font-semibold text-crema" title={usuario.email}>
                  {usuario.nombre}
                </span>
                {rolPrincipal && (
                  <span className="rounded-full bg-arena/20 px-2 py-0.5 text-[11px] font-semibold text-arena">
                    {ETIQUETA_ROL[rolPrincipal]}
                  </span>
                )}
              </div>
              <CerrarSesion />
            </div>
            <MenuMovil enlaces={enlaces} nombre={usuario.nombre} email={usuario.email} autenticado />
          </>
        ) : (
          <>
            <div className="hidden items-center gap-2 md:flex">
              <Link
                href="/login"
                className="rounded-xl border border-white/25 px-4 py-2 text-sm font-semibold text-crema transition hover:bg-white/10"
              >
                Iniciar sesión
              </Link>
              <Link
                href="/registro"
                className="rounded-xl bg-arena px-4 py-2 text-sm font-bold text-cafe shadow-sm transition hover:bg-arena-clara"
              >
                Crear cuenta
              </Link>
            </div>
            <MenuMovil enlaces={ENLACES_PUBLICOS} autenticado={false} />
          </>
        )}
      </div>

      <BarraNavegacion enlaces={enlaces} />
    </header>
  );
}
