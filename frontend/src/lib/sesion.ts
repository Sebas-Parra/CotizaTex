import type { Rol, UsuarioSesion } from './tipos';

export const COOKIE_TOKEN = 'ctx_token';

/**
 * Lee los claims del JWT sin verificar la firma. Solo se usa para decidir menús y redirecciones;
 * cada microservicio vuelve a validar el token con la clave pública de MS2.
 */
export function leerToken(token: string | undefined): UsuarioSesion | null {
  if (!token) return null;
  try {
    const [, payload] = token.split('.');
    // atob devuelve bytes (Latin-1); TextDecoder los interpreta como UTF-8 para conservar tildes y eñes.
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
