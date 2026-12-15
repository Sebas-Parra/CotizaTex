'use client';

/** Cliente HTTP del navegador: todas las llamadas pasan por el BFF (/bff/...), que agrega el token. */
export class ApiError extends Error {
  constructor(
    public status: number,
    mensaje: string,
    public detalles?: unknown,
  ) {
    super(mensaje);
  }
}

export async function api<T>(ruta: string, opciones: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...resto } = opciones;
  const resp = await fetch(`/bff/${ruta.replace(/^\//, '')}`, {
    ...resto,
    headers: json !== undefined ? { 'Content-Type': 'application/json', ...headers } : headers,
    body: json !== undefined ? JSON.stringify(json) : resto.body,
    cache: 'no-store',
  });
  if (resp.status === 401 && typeof window !== 'undefined' && !ruta.startsWith('sesion')) {
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    throw new ApiError(401, 'Tu sesión expiró');
  }
  if (resp.status === 204) return undefined as T;
  const tipo = resp.headers.get('content-type') ?? '';
  const cuerpo = tipo.includes('application/json') ? await resp.json() : null;
  if (!resp.ok) {
    const mensaje = typeof cuerpo?.mensaje === 'string' ? cuerpo.mensaje : `Error ${resp.status}`;
    throw new ApiError(resp.status, mensaje, cuerpo?.detalles);
  }
  return cuerpo as T;
}

/** Convierte una URL de la API ("/api/diseno/...") en la ruta equivalente del BFF. */
export const urlBff = (url: string) => url.replace(/^\/api\//, '/bff/');

export const usd = (n: number) =>
  new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(n);

export const fecha = (iso: string | null | undefined, conHora = false) =>
  iso
    ? new Intl.DateTimeFormat('es-EC', {
        dateStyle: 'medium',
        ...(conHora ? { timeStyle: 'short' } : {}),
        timeZone: 'America/Guayaquil',
      }).format(new Date(iso))
    : '—';

export const codigo = (id: string) => id.slice(0, 8).toUpperCase();

export function mensajeError(e: unknown): string {
  return e instanceof Error ? e.message : 'Ocurrió un error inesperado';
}
