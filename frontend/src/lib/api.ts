'use client';

export class ApiError extends Error {
  constructor(
    public status: number,
    mensaje: string,
    public detalles?: unknown,
  ) {
    super(mensaje);
  }
}

let redirigiendoLogin = false;

export async function api<T>(ruta: string, opciones: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...resto } = opciones;
  const resp = await fetch(`/bff/${ruta.replace(/^\//, '')}`, {
    ...resto,
    headers: json !== undefined ? { 'Content-Type': 'application/json', ...headers } : headers,
    body: json !== undefined ? JSON.stringify(json) : resto.body,
    cache: 'no-store',
  });
  if (resp.status === 401 && typeof window !== 'undefined' && !ruta.startsWith('sesion')) {
    if (!redirigiendoLogin) {
      redirigiendoLogin = true;
      await fetch('/bff/sesion', { method: 'DELETE' }).catch(() => undefined);
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    }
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

export const urlBff = (url: string) => url.replace(/^\/api\//, '/bff/');

export const usd = (n: number) =>
  new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(n);

const formatoFecha = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Guayaquil',
});

const formatoFechaHora = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'America/Guayaquil',
});

export const fecha = (iso: string | null | undefined, conHora = false) =>
  iso ? (conHora ? formatoFechaHora : formatoFecha).format(new Date(iso)).replace(',', '') : '—';

export function fechaCorta(yyyyMmDd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(yyyyMmDd);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : yyyyMmDd;
}

export const codigo = (id: string) => id.slice(0, 8).toUpperCase();

export function mensajeError(e: unknown): string {
  return e instanceof Error ? e.message : 'Ocurrió un error inesperado';
}
