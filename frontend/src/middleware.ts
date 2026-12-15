import { NextRequest, NextResponse } from 'next/server';
import { COOKIE_TOKEN, inicioDe, leerToken } from './lib/sesion';
import type { Rol } from './lib/tipos';

const PROTEGIDAS: Array<[string, Rol]> = [
  ['/cliente', 'CLIENTE'],
  ['/admin', 'ADMIN'],
  ['/produccion', 'PRODUCCION'],
];

/** Rutas protegidas según el rol del JWT. */
export function middleware(req: NextRequest) {
  const usuario = leerToken(req.cookies.get(COOKIE_TOKEN)?.value);
  const ruta = req.nextUrl.pathname;

  if ((ruta === '/login' || ruta === '/registro') && usuario) {
    return NextResponse.redirect(new URL(inicioDe(usuario), req.url));
  }

  const regla = PROTEGIDAS.find(([prefijo]) => ruta === prefijo || ruta.startsWith(`${prefijo}/`));
  if (!regla) return NextResponse.next();

  if (!usuario) {
    const login = new URL('/login', req.url);
    login.searchParams.set('next', ruta);
    const resp = NextResponse.redirect(login);
    resp.cookies.delete(COOKIE_TOKEN);
    return resp;
  }
  if (!usuario.roles.includes(regla[1])) {
    return NextResponse.redirect(new URL(inicioDe(usuario), req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/cliente/:path*', '/admin/:path*', '/produccion/:path*', '/login', '/registro'],
};
