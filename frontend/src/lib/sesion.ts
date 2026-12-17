import type { Rol, UsuarioSesion } from './tipos';

export const COOKIE_TOKEN = 'ctx_token';

export function leerToken(token: string | undefined): UsuarioSesion | null {
  if (!token) return null;
  try {
    const [, payload] = token.split('.');
    const binario = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const json = JSON.parse(new TextDecoder().decode(Uint8Array.from(binario, (c) => c.charCodeAt(0))));
    if (typeof json.exp !== 'number' || json.exp * 1000 < Date.now()) return null;
    return {
      id: json.sub,
      email: json.email ?? '',
      nombre: json.nombre ?? json.email ?? '',
      roles: (Array.isArray(json.roles) ? json.roles : []) as Rol[],
      exp: json.exp,
    };
  } catch {
    return null;
  }
}

export const INICIO_POR_ROL: Record<Rol, string> = {
  CLIENTE: '/cliente/pedidos',
  ADMIN: '/admin/cotizaciones',
  PRODUCCION: '/produccion',
};

export function inicioDe(usuario: UsuarioSesion): string {
  const rol = usuario.roles.find((r) => r in INICIO_POR_ROL);
  return rol ? INICIO_POR_ROL[rol] : '/';
}
